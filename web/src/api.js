import { AlmacenMemoria } from '../../nucleo/almacen-memoria.js';
import { ErrorDominio } from '../../nucleo/errores.js';
import { OPERACIONES } from '../../nucleo/operaciones.js';
import { sembrarDemo } from '../../nucleo/semilla.js';
import { ServicioPedidos } from '../../nucleo/servicio.js';

const CLAVE_CONEXION = 'pedidos.conexion';
const CLAVE_TOKEN = 'pedidos.token';
const CLAVE_DATOS = 'pedidos.datos';
const ESPERA_MAXIMA = 15_000;

/** `local`: datos en este dispositivo. `servidor`: API; url vacía es la que sirvió la página. */
const CONEXION_INICIAL = { modo: __MODO_LOCAL__ ? 'local' : 'servidor', url: '' };

export const permiteLocal = __MODO_LOCAL__;

export function leerConexion() {
  return JSON.parse(localStorage.getItem(CLAVE_CONEXION)) ?? CONEXION_INICIAL;
}

export function guardarConexion(conexion) {
  localStorage.setItem(CLAVE_CONEXION, JSON.stringify(conexion));
  localStorage.removeItem(CLAVE_TOKEN);
}

export const haySesion = () => Boolean(localStorage.getItem(CLAVE_TOKEN));
export const olvidarSesion = () => localStorage.removeItem(CLAVE_TOKEN);

function construirRuta(ruta, datos) {
  const resto = { ...datos };
  const camino = ruta.replace(/:(\w+)/g, (_, campo) => {
    const valor = encodeURIComponent(resto[campo]);
    delete resto[campo];
    return valor;
  });
  return { camino, resto };
}

async function pedirJson(url, opciones) {
  let respuesta;
  try {
    respuesta = await fetch(url, { ...opciones, signal: AbortSignal.timeout(ESPERA_MAXIMA) });
  } catch {
    throw new ErrorDominio('No hay conexión con el servidor. Revisa la red o la dirección configurada.', 503);
  }
  const cuerpo = await respuesta.json().catch(() => null);
  if (!respuesta.ok || !cuerpo) {
    throw new ErrorDominio(cuerpo?.error ?? 'El servidor dio una respuesta inesperada.', respuesta.ok ? 502 : respuesta.status);
  }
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
  };
}

async function clienteLocal() {
  const almacen = new AlmacenMemoria({
    leer: () => localStorage.getItem(CLAVE_DATOS),
    escribir: (texto) => localStorage.setItem(CLAVE_DATOS, texto),
  });
  // Otra pestaña puede haber cambiado los datos.
  window.addEventListener('storage', (evento) => evento.key === CLAVE_DATOS && almacen.recargar());
  await sembrarDemo(almacen);
  const servicio = new ServicioPedidos(almacen);
  return { ejecutar: (...args) => servicio.ejecutar(...args), esDemo: async () => true };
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

export async function probarServidor(url) {
  const { estado } = await pedirJson(`${url}/api/salud`);
  if (estado !== 'ok') throw new ErrorDominio('Esa dirección no es un servidor de pedidos.');
}

/** Llama una operación; si la sesión venció avisa a la app para volver al ingreso. */
export async function api(nombre, datos = {}) {
  try {
    const resultado = await (await obtenerCliente()).ejecutar(nombre, datos, localStorage.getItem(CLAVE_TOKEN) ?? '');
    if (nombre === 'iniciarSesion') localStorage.setItem(CLAVE_TOKEN, resultado.token);
    return resultado;
  } catch (error) {
    if (error.estado === 401 && nombre !== 'iniciarSesion') {
      olvidarSesion();
      window.dispatchEvent(new Event('sesion-terminada'));
    }
    throw error;
  }
}
