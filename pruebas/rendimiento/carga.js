import { mkdirSync, writeFileSync } from 'node:fs';
import autocannon from 'autocannon';
import { iniciarServidor } from '../../servidor/iniciar.js';

const servidor = await iniciarServidor({ archivo: ':memory:', puerto: 0, host: '127.0.0.1', demo: true });
const url = `http://127.0.0.1:${servidor.puerto}/api`;
const json = { 'Content-Type': 'application/json' };
const credencial = async (correo, clave) => {
  const sesion = await fetch(`${url}/sesion`, { method: 'POST', headers: json, body: JSON.stringify({ correo, clave }) });
  return { ...json, Authorization: `Bearer ${(await sesion.json()).token}` };
};
const headers = await credencial('admin@pedidos.local', 'Admin2026');
const deReparto = await credencial('repartidor@pedidos.local', 'Reparto2026');
const enviar = async (ruta, datos, credenciales = headers) => {
  const r = await fetch(url + ruta, { method: 'POST', headers: credenciales, body: JSON.stringify(datos) });
  if (!r.ok) throw new Error(`${ruta}: ${await r.text()}`);
  return r.status === 204 ? null : r.json();
};
const crear = (ruta, datos) => enviar(ruta, datos);

const PEDIDOS_PREVIOS = 500;
const producto = await crear('/productos', { nombre: 'Carga', codigo: 'CARGA', precio: 1000, iva: 19, existencias: 1_000_000, minimo: 0 });
const pedido = { clienteId: 1, items: [{ productoId: producto.id, cantidad: 1 }] };
for (let i = 0; i < PEDIDOS_PREVIOS; i++) await crear('/pedidos', pedido);

// RNF-02: 50 paradas en puntos distintos, medidas como las pide el navegador.
const MANANA = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
let azar = 7;
const siguiente = () => (azar = (azar * 16807) % 2147483647) / 2147483647;
const pedidoIds = [];
for (let i = 0; i < 50; i++) {
  const cliente = await crear('/clientes', { nombre: `Parada ${i}`, documento: `P${i}`, lat: 4.55 + siguiente() * 0.2, lng: -74.15 + siguiente() * 0.13 });
  pedidoIds.push((await crear('/pedidos', { ...pedido, clienteId: cliente.id, fechaEntrega: MANANA })).id);
}
const { repartidores: [repartidor] } = await fetch(`${url}/configuracion`, { headers }).then((r) => r.json());
const inicio = performance.now();
const ruta50 = await crear('/rutas', { fecha: MANANA, repartidorId: repartidor.id, pedidoIds, optimizar: true });
const optimizacion = { paradas: ruta50.paradas.length, ms: Math.round(performance.now() - inicio) };

await enviar('/mi-jornada', {}, deReparto);
const { seguimiento } = await fetch(`${url}/pedidos/3`, { headers }).then((r) => r.json());

const escenarios = [
  { nombre: 'Consultar productos', ruta: '/productos' },
  { nombre: 'Listar pedidos', ruta: '/pedidos' },
  { nombre: 'Ver el panel', ruta: '/resumen' },
  { nombre: 'Crear pedido', ruta: '/pedidos', method: 'POST', body: JSON.stringify(pedido) },
  { nombre: 'Seguimiento del cliente', ruta: `/seguimiento/${seguimiento}` },
  { nombre: 'Recibir una ubicación', ruta: '/mi-posicion', method: 'PUT', headers: deReparto, body: JSON.stringify({ lat: 4.64, lng: -74.07 }) },
];
const SEGUNDOS = 6;
const resultados = [];
for (const { nombre, ruta, ...resto } of escenarios) {
  const r = await autocannon({ url: url + ruta, connections: 20, duration: SEGUNDOS, headers, ...resto });
  resultados.push({ nombre, porSegundo: Math.round(r.requests.average), p50: r.latency.p50, p97_5: r.latency.p97_5, p99: r.latency.p99, solicitudes: r.requests.total, errores: r.errors + r.non2xx });
}
await servidor.cerrar();
mkdirSync('docs/metricas', { recursive: true });
writeFileSync('docs/metricas/rendimiento.json', JSON.stringify({ conexiones: 20, segundos: SEGUNDOS, pedidosPrevios: PEDIDOS_PREVIOS, optimizacion, resultados }, null, 2));
console.table(resultados);
console.log(optimizacion);
if (resultados.some((r) => r.errores) || optimizacion.ms >= 5000) process.exit(1);
