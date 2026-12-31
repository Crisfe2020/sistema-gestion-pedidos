import { diaDe } from './fechas.js';

/** Estados de la versión 1.0 y su equivalente actual. */
export const ESTADOS_ANTERIORES = { confirmado: 'en_preparacion', enviado: 'en_ruta' };
const actual = (estado) => ESTADOS_ANTERIORES[estado] ?? estado;

/** Lleva a la versión 2 los datos guardados en el dispositivo por la versión 1.0. */
export function migrarDatos(datos) {
  if (datos.rutas) return datos;
  for (const cliente of Object.values(datos.clientes)) Object.assign(cliente, { barrio: '', referencia: '', lat: null, lng: null });
  for (const pedido of Object.values(datos.pedidos)) {
    Object.assign(pedido, { estado: actual(pedido.estado), fechaEntrega: diaDe(pedido.creado), prioridad: false, rutaId: null });
    pedido.historial.forEach((h) => { h.estado = actual(h.estado); });
    pedido.items.forEach((i) => Object.assign(i, { codigo: datos.productos[i.productoId]?.codigo ?? '', observacion: '' }));
  }
  return datos;
}
