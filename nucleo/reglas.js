import { ErrorDominio } from './errores.js';

/** Etapas del pedido en orden; `fallido` y `cancelado` quedan fuera de la ruta normal. */
export const RUTA = ['pendiente', 'en_preparacion', 'listo', 'en_ruta', 'entregado'];

export const NOMBRE_ESTADO = {
  pendiente: 'Pendiente',
  en_preparacion: 'En preparación',
  listo: 'Listo',
  en_ruta: 'En ruta',
  entregado: 'Entregado',
  fallido: 'Fallido',
  cancelado: 'Cancelado',
};

export const TRANSICIONES = {
  pendiente: ['en_preparacion', 'cancelado'],
  en_preparacion: ['listo', 'cancelado'],
  listo: ['en_ruta', 'cancelado'],
  en_ruta: ['entregado', 'fallido', 'listo'],
  entregado: [],
  fallido: ['listo', 'cancelado'],
  cancelado: [],
};

export const MOTIVOS = {
  ausente: 'Nadie recibió el pedido',
  direccion: 'Dirección errada',
  rechazado: 'Cliente rechazó el pedido',
  averiado: 'Producto averiado',
  acceso: 'No se pudo acceder al lugar',
  otro: 'Otro motivo',
};

export const TASAS_IVA = [0, 5, 19];
export const ROLES = ['admin', 'vendedor', 'repartidor'];
const MAXIMO = 1_000_000_000;

export function puedeCambiar(actual, nuevo) {
  return TRANSICIONES[actual]?.includes(nuevo) ?? false;
}

/**
 * Cambios que hace la oficina. Salir, entregar o fallar lo registra el repartidor,
 * salvo en pedidos que ya estaban en camino sin una ruta asignada.
 */
export function cambiosManuales({ estado, rutaId }) {
  if (estado === 'en_ruta') return rutaId ? [] : ['entregado', 'fallido'];
  if (estado === 'fallido') return ['cancelado'];
  return TRANSICIONES[estado].filter((nuevo) => nuevo !== 'en_ruta');
}

/** Totales en pesos enteros. El IVA se calcula por línea, después del descuento. */
export function calcularTotales(items, descuentoPct = 0) {
  const totales = { subtotal: 0, descuento: 0, iva: 0, total: 0 };
  for (const { cantidad, precio, iva } of items) {
    const base = cantidad * precio;
    const descuento = Math.round((base * descuentoPct) / 100);
    totales.subtotal += base;
    totales.descuento += descuento;
    totales.iva += Math.round(((base - descuento) * iva) / 100);
  }
  totales.total = totales.subtotal - totales.descuento + totales.iva;
  return totales;
}

export function texto(valor, campo, { min = 1, max = 120 } = {}) {
  const limpio = typeof valor === 'string' ? valor.trim() : '';
  if (limpio.length < min) {
    throw new ErrorDominio(min <= 1 ? `Escribe ${campo}.` : `${campo} necesita al menos ${min} caracteres.`);
  }
  if (limpio.length > max) throw new ErrorDominio(`${campo} admite máximo ${max} caracteres.`);
  return limpio;
}

export function textoOpcional(valor, campo, max = 300) {
  return valor == null ? '' : texto(valor, campo, { min: 0, max });
}

export function entero(valor, campo, { min = 0, max = MAXIMO } = {}) {
  const numero = typeof valor === 'string' && valor.trim() !== '' ? Number(valor) : valor;
  if (!Number.isInteger(numero) || numero < min || numero > max) {
    throw new ErrorDominio(`${campo} debe ser un número entero entre ${min} y ${max}.`);
  }
  return numero;
}

/** Latitud y longitud juntas, o ambas vacías. */
export function ubicacion({ lat, lng }, obligatoria = false) {
  const falta = (v) => v == null || v === '';
  if (!obligatoria && falta(lat) && falta(lng)) return { lat: null, lng: null };
  const punto = { lat: Number(lat), lng: Number(lng) };
  if (falta(lat) || falta(lng) || !(Math.abs(punto.lat) <= 90) || !(Math.abs(punto.lng) <= 180)) {
    throw new ErrorDominio('La ubicación no es válida.');
  }
  return punto;
}

export function correo(valor) {
  const limpio = texto(valor, 'el correo').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio)) throw new ErrorDominio('El correo no es válido.');
  return limpio;
}

export function clave(valor) {
  if (typeof valor !== 'string' || valor.length < 8 || valor.length > 128 || !/\d/.test(valor) || !/\p{L}/u.test(valor)) {
    throw new ErrorDominio('La contraseña necesita entre 8 y 128 caracteres, con letras y números.');
  }
  return valor;
}

export function unoDe(valor, opciones, campo) {
  if (!opciones.includes(valor)) throw new ErrorDominio(`${campo} no es válido.`);
  return valor;
}
