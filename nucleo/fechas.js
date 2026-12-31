import { ErrorDominio } from './errores.js';

const DESFASE = 5 * 60 * 60 * 1000;

/** Día calendario en Colombia, que usa UTC-5 todo el año. */
export const diaDe = (fecha) => new Date(new Date(fecha).getTime() - DESFASE).toISOString().slice(0, 10);
export const horaDe = (fecha) => new Date(new Date(fecha).getTime() - DESFASE).getUTCHours();

export function validarDia(valor, campo) {
  const fecha = new Date(`${valor}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || Number.isNaN(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor) {
    throw new ErrorDominio(`${campo} debe ser una fecha válida.`);
  }
  return valor;
}
