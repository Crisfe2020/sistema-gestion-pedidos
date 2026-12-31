import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { diaDe } from '../../nucleo/fechas.js';
import { api, escuchar } from './api.js';

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const fechaCorta = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const fechaLarga = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

const hora = new Intl.DateTimeFormat('es-CO', { timeStyle: 'short' });
const diaLargo = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

export const hoy = () => diaDe(new Date());
export const horaCorta = (iso) => hora.format(new Date(iso));
/** Para fechas sin hora, como el día de entrega. */
export const dia = (valor) => diaLargo.format(new Date(valor));
export const kilometros = (valor) => `${valor.toLocaleString('es-CO')} km`;
export const cantidad = (n, singular, plural = `${singular}s`) => `${n} ${n === 1 ? singular : plural}`;

export function duracion(minutos) {
  const horas = Math.floor(minutos / 60);
  return horas ? `${horas} h ${minutos % 60} min` : `${minutos} min`;
}

export const dinero = (valor) => pesos.format(valor || 0); // evita «-$ 0»
export const fecha = (iso) => fechaCorta.format(new Date(iso));
export const fechaHora = (iso) => fechaLarga.format(new Date(iso));

function escucharRuta(avisar) {
  window.addEventListener('hashchange', avisar);
  return () => window.removeEventListener('hashchange', avisar);
}

/** Ruta actual a partir del hash: `#/pedidos/3` → ['pedidos', '3']. */
export function useRuta() {
  const hash = useSyncExternalStore(escucharRuta, () => location.hash);
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}

export const ir = (ruta) => {
  location.hash = `#/${ruta}`;
};

/** Consulta una operación y la repite cuando cambian sus datos. Ignora respuestas atrasadas. */
export function useConsulta(nombre, datos = {}) {
  const firma = JSON.stringify(datos);
  const [estado, setEstado] = useState({ datos: null, error: null });
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vigente = true;
    api(nombre, JSON.parse(firma)).then(
      (resultado) => vigente && setEstado({ datos: resultado, error: null }),
      (error) => vigente && setEstado({ datos: null, error }),
    );
    return () => {
      vigente = false;
    };
  }, [nombre, firma, vuelta]);
  const recargar = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...estado, recargar };
}

/** Repite `accion` cuando hay cambios, como máximo una vez por segundo. */
export function useEnVivo(accion, seguimiento) {
  useEffect(() => {
    let reloj = null;
    const dejar = escuchar(() => {
      reloj ??= setTimeout(() => {
        reloj = null;
        accion();
      }, 1000);
    }, seguimiento);
    return () => {
      dejar();
      clearTimeout(reloj);
    };
  }, [accion, seguimiento]);
}

/** Envía una acción evitando dobles envíos y conserva el mensaje de error. */
export function useAccion(accion) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  async function ejecutar(...args) {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      await accion(...args);
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setOcupado(false);
    }
  }
  return { ejecutar, ocupado, error };
}

export function useRetraso(valor, ms = 250) {
  const [retrasado, setRetrasado] = useState(valor);
  useEffect(() => {
    const reloj = setTimeout(() => setRetrasado(valor), ms);
    return () => clearTimeout(reloj);
  }, [valor, ms]);
  return retrasado;
}
