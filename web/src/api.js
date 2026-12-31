import { AlmacenMemoria } from '../../nucleo/almacen-memoria.js';
import { ErrorDominio } from '../../nucleo/errores.js';
import { OPERACIONES } from '../../nucleo/operaciones.js';
import { sembrarDemo } from '../../nucleo/semilla.js';
import { ServicioPedidos } from '../../nucleo/servicio.js';
import { esNativo, guardarDuradero, olvidarDuradero, pedirNativo } from './nativo.js';

const CLAVE_CONEXION = 'pedidos.conexion';
const CLAVE_TOKEN = 'pedidos.token';
const CLAVE_DATOS = 'pedidos.datos';
const CLAVE_USUARIO = 'pedidos.usuario';
const ESPERA_MAXIMA = 15_000;
const REINTENTO = 3000;

/** `local`: datos en este dispositivo. `servidor`: API; url vacía es la que sirvió la página. */
const CONEXION_INICIAL = { modo: __MODO_LOCAL__ ? 'local' : 'servidor', url: '' };

export const permiteLocal = __MODO_LOCAL__;

export function leerConexion() {
  return JSON.parse(localStorage.getItem(CLAVE_CONEXION)) ?? CONEXION_INICIAL;
}

export function guardarConexion(conexion) {
  guardarDuradero(CLAVE_CONEXION, JSON.stringify(conexion));
  olvidarDuradero(CLAVE_TOKEN);
}

export const haySesion = () => Boolean(localStorage.getItem(CLAVE_TOKEN));
export function olvidarSesion() {
  olvidarDuradero(CLAVE_TOKEN);
  olvidarDuradero(CLAVE_USUARIO);
}

/** Con los datos solo en este teléfono, un enlace no le serviría al cliente. */
export const enlacesPublicos = () => !esNativo || Boolean(leerConexion().url);

/** Dirección pública que recibe el cliente para ver su pedido. */
export function enlaceSeguimiento(token) {
  const base = leerConexion().url || location.origin + location.pathname.replace(/index\.html$/, '');
  return `${base.replace(/\/$/, '')}/#/seguimiento/${token}`;
}

function construirRuta(ruta, datos) {
  const resto = { ...datos };
  const camino = ruta.replace(/:(\w+)/g, (_, campo) => {
    const valor = encodeURIComponent(resto[campo]);
    delete resto[campo];
    return valor;
  });
  return { camino, resto };
}

async function pedirWeb(url, opciones) {
  const respuesta = await fetch(url, { ...opciones, signal: AbortSignal.timeout(ESPERA_MAXIMA) });
  return { estado: respuesta.status, cuerpo: await respuesta.json().catch(() => null) };
}

async function pedirJson(url, opciones) {
  const { estado, cuerpo } = await (esNativo ? pedirNativo : pedirWeb)(url, opciones, ESPERA_MAXIMA).catch(() => {
    throw new ErrorDominio('No hay conexión con el servidor. Revisa la red o la dirección configurada.', 503);
  });
  const correcta = estado >= 200 && estado < 300;
  if (!correcta || !cuerpo) throw new ErrorDominio(cuerpo?.error ?? 'El servidor dio una respuesta inesperada.', correcta ? 502 : estado);
  return cuerpo;
}

function clienteHttp(url) {
  return {
    ejecutar(nombre, datos, token) {
      const { metodo, ruta } = OPERACIONES[nombre];
      const { camino, resto } = construirRuta(ruta, datos);
      const enCuerpo = metodo === 'POST' || metodo === 'PUT';
      const consulta = enCuerpo ? '' : `?${new URLSearchParams(resto)}`;
      return pedirJson(`${url}/api${camino}${consulta}`, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
        body: enCuerpo ? JSON.stringify(resto) : undefined,
      });
    },
    esDemo: async () => (await pedirJson(`${url}/api/salud`)).demo,
    escuchar: (seguimiento, alCambiar) => escucharServidor(url, seguimiento, alCambiar),
  };
}

const pausa = (ms) => new Promise((listo) => { setTimeout(listo, ms); });

async function leerAvisos(respuesta, alCambiar) {
  const lector = respuesta.body.pipeThrough(new TextDecoderStream()).getReader();
  for (;;) {
    const { done, value } = await lector.read();
    if (done) return;
    if (value.includes('data:')) alCambiar();
  }
}

/** Abre el canal hasta que se corte. Devuelve false si el servidor lo negó. */
async function abrirCanal(direccion, opciones, alCambiar, esReintento) {
  const respuesta = await fetch(direccion, opciones);
  if ([401, 403, 404].includes(respuesta.status)) return false;
  if (!respuesta.ok) return true;
  if (esReintento) alCambiar(); // recupera lo ocurrido durante el corte
  await leerAvisos(respuesta, alCambiar);
  return true;
}

/** Mantiene abierto el canal en vivo y lo retoma cuando vuelve la red. */
function escucharServidor(url, seguimiento, alCambiar) {
  const control = new AbortController();
  const ruta = seguimiento ? `/seguimiento/${encodeURIComponent(seguimiento)}/eventos` : '/eventos';
  (async () => {
    for (let intento = 0; !control.signal.aborted; intento++) {
      try {
        const headers = seguimiento ? {} : { Authorization: `Bearer ${localStorage.getItem(CLAVE_TOKEN) ?? ''}` };
        if (!(await abrirCanal(`${url}/api${ruta}`, { headers, signal: control.signal }, alCambiar, intento > 0))) return;
      } catch { /* sin red: se reintenta */ }
      await pausa(REINTENTO);
    }
  })();
  return () => control.abort();
}

async function clienteLocal() {
  const almacen = new AlmacenMemoria({
    leer: () => localStorage.getItem(CLAVE_DATOS),
    escribir: (texto) => guardarDuradero(CLAVE_DATOS, texto),
  });
  // Otra pestaña puede haber cambiado los datos.
  const oyentes = new Set();
  window.addEventListener('storage', (evento) => {
    if (evento.key !== CLAVE_DATOS) return;
    almacen.recargar();
    oyentes.forEach((oyente) => oyente());
  });
  await sembrarDemo(almacen);
  const servicio = new ServicioPedidos(almacen);
  const escuchar = (_seguimiento, alCambiar) => {
    oyentes.add(alCambiar);
    const dejar = servicio.escuchar(alCambiar);
    return () => {
      dejar();
      oyentes.delete(alCambiar);
    };
  };
  return { ejecutar: (...args) => servicio.ejecutar(...args), esDemo: async () => true, escuchar };
}

let cliente;

function obtenerCliente() {
  const { modo, url } = leerConexion();
  cliente ??= modo === 'local' ? clienteLocal() : Promise.resolve(clienteHttp(url));
  return cliente;
}

export async function esDemo() {
  return (await obtenerCliente()).esDemo();
}

/** Llama a `alCambiar` cuando cambia algo que este usuario o enlace puede ver. */
export function escuchar(alCambiar, seguimiento) {
  let dejar = null;
  let cerrado = false;
  obtenerCliente().then((c) => {
    if (!cerrado) dejar = c.escuchar(seguimiento, alCambiar);
  });
  return () => {
    cerrado = true;
    dejar?.();
  };
}

/** Usuario de la sesión; sin red se usa el último conocido para no expulsar al repartidor. */
export async function recuperarUsuario() {
  try {
    const usuario = await api('sesionActual');
    guardarDuradero(CLAVE_USUARIO, JSON.stringify(usuario));
    return usuario;
  } catch (error) {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_USUARIO));
    if (error.estado === 503 && guardado) return guardado;
    throw error;
  }
}

export async function probarServidor(url) {
  const { estado } = await pedirJson(`${url}/api/salud`);
  if (estado !== 'ok') throw new ErrorDominio('Esa dirección no es un servidor de pedidos.');
}

/** Llama una operación; si la sesión venció avisa a la app para volver al ingreso. */
export async function api(nombre, datos = {}) {
  try {
    const resultado = await (await obtenerCliente()).ejecutar(nombre, datos, localStorage.getItem(CLAVE_TOKEN) ?? '');
    if (nombre === 'iniciarSesion') {
      guardarDuradero(CLAVE_TOKEN, resultado.token);
      guardarDuradero(CLAVE_USUARIO, JSON.stringify(resultado.usuario));
    }
    return resultado;
  } catch (error) {
    if (error.estado === 401 && nombre !== 'iniciarSesion') {
      olvidarSesion();
      window.dispatchEvent(new Event('sesion-terminada'));
    }
    throw error;
  }
}
