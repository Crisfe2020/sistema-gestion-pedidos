import { ErrorDominio } from './errores.js';

/** Etapas del pedido en orden; `cancelado` queda fuera de la ruta normal. */
export const RUTA = ['pendiente', 'confirmado', 'en_preparacion', 'enviado', 'entregado'];

export const NOMBRE_ESTADO = {
  pendiente: 'Pendiente',
  confirmado: 'Confirmado',
  en_preparacion: 'En preparación',
  enviado: 'Enviado',
  entregado: 'Entregado',
  cancelado: 'Cancelado',
};

export const TRANSICIONES = {
  pendiente: ['confirmado', 'cancelado'],
  confirmado: ['en_preparacion', 'cancelado'],
  en_preparacion: ['enviado', 'cancelado'],
  enviado: ['entregado'],
  entregado: [],
  cancelado: [],
};

export const TASAS_IVA = [0, 5, 19];
export const ROLES = ['admin', 'vendedor'];
const MAXIMO = 1_000_000_000;

export function puedeCambiar(actual, nuevo) {
  return TRANSICIONES[actual]?.includes(nuevo) ?? false;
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
