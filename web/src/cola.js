import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { api } from './api.js';
import { guardarDuradero, notificarAlertas, olvidarDuradero } from './nativo.js';
import { useEnVivo } from './utiles.js';

/* Los cambios de estado del repartidor pasan siempre por esta cola: con red salen al
   instante y sin red esperan en el dispositivo, en orden. */
const CLAVE_COLA = 'pedidos.cola';
const CLAVE_JORNADA = 'pedidos.jornada';
const REINTENTO = 10_000;
const CAMBIO = 'cola-cambiada';

const leerTexto = () => localStorage.getItem(CLAVE_COLA) ?? '[]';
const leer = () => JSON.parse(leerTexto());

function escribir(cola) {
  guardarDuradero(CLAVE_COLA, JSON.stringify(cola));
  window.dispatchEvent(new Event(CAMBIO));
}

function suscribir(avisar) {
  window.addEventListener(CAMBIO, avisar);
  return () => window.removeEventListener(CAMBIO, avisar);
}

export const olvidarJornada = () => olvidarDuradero(CLAVE_JORNADA);

export function encolar(usuarioId, datos) {
  try {
    escribir([...leer(), { clave: `${Date.now()}-${Math.random()}`, usuarioId, datos: { ...datos, fecha: new Date().toISOString() } }]);
  } catch {
    throw new Error('El dispositivo no tiene espacio para guardar más cambios. Busca conexión para enviarlos.');
  }
}

const temporal = ({ estado }) => estado === 503 || estado === 401 || !(estado < 500);
let enviando = false;

/** Devuelve false si el cambio debe esperar a que vuelva la conexión. */
async function enviarCambio(cambio, alRechazar) {
  try {
    await api('actualizarParada', cambio.datos);
  } catch (error) {
    if (temporal(error)) return false;
    alRechazar(error.message);
  }
  escribir(leer().filter((c) => c.clave !== cambio.clave));
  return true;
}

/** Envía en orden. Un rechazo definitivo se informa; un fallo de red deja la cola como está. */
async function sincronizar(usuarioId, alRechazar) {
  if (enviando) return;
  enviando = true;
  try {
    let primero = leer().find((c) => c.usuarioId === usuarioId);
    while (primero && (await enviarCambio(primero, alRechazar))) primero = leer().find((c) => c.usuarioId === usuarioId);
  } finally {
    enviando = false;
  }
}

/** Muestra de inmediato los cambios que aún no llegan al servidor. */
function aplicar(jornada, cambios) {
  if (!jornada?.ruta || !cambios.length) return jornada;
  const paradas = cambios.reduce(
    (lista, { datos }) => lista.map((p) => {
      if (p.pedidoId === datos.id) return { ...p, estado: datos.estado, porEnviar: true };
      return datos.estado === 'en_camino' && p.estado === 'en_camino' ? { ...p, estado: 'pendiente' } : p;
    }),
    jornada.ruta.paradas,
  );
  const cerradas = (estado) => paradas.filter((p) => p.estado === estado).length - jornada.ruta.paradas.filter((p) => p.estado === estado).length;
  const { resumen } = jornada;
  const entregadas = resumen.entregadas + cerradas('entregada');
  const fallidas = resumen.fallidas + cerradas('fallida');
  return { ...jornada, resumen: { ...resumen, entregadas, fallidas, pendientes: resumen.total - entregadas - fallidas }, ruta: { ...jornada.ruta, paradas } };
}

function jornadaGuardada(usuarioId) {
  const guardada = JSON.parse(localStorage.getItem(CLAVE_JORNADA));
  return guardada?.usuarioId === usuarioId ? guardada.datos : null;
}

/** Jornada del repartidor, disponible también sin conexión. */
export function useJornada(usuarioId) {
  const [jornada, setJornada] = useState(() => jornadaGuardada(usuarioId));
  const [error, setError] = useState(null);
  const [rechazo, setRechazo] = useState('');
  const texto = useSyncExternalStore(suscribir, leerTexto);
  const pendientes = JSON.parse(texto).filter((c) => c.usuarioId === usuarioId);

  const recargar = useCallback(async () => {
    try {
      await sincronizar(usuarioId, setRechazo);
      const datos = await api('miJornada');
      guardarDuradero(CLAVE_JORNADA, JSON.stringify({ usuarioId, datos }));
      setJornada(datos);
      notificarAlertas(datos.alertas);
      setError(null);
    } catch (fallo) {
      setError(fallo);
    }
  }, [usuarioId]);

  useEnVivo(recargar);
  useEffect(() => {
    const primera = setTimeout(recargar);
    const reloj = setInterval(recargar, REINTENTO);
    window.addEventListener('online', recargar);
    return () => {
      clearTimeout(primera);
      clearInterval(reloj);
      window.removeEventListener('online', recargar);
    };
  }, [recargar]);

  const cambiar = (datos) => {
    setRechazo('');
    encolar(usuarioId, datos);
    recargar();
  };
  return { jornada: aplicar(jornada, pendientes), porEnviar: pendientes.length, error, rechazo, recargar, cambiar };
}
