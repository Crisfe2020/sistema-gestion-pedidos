import { mkdirSync, writeFileSync } from 'node:fs';
import autocannon from 'autocannon';
import { iniciarServidor } from '../../servidor/iniciar.js';

const servidor = await iniciarServidor({ archivo: ':memory:', puerto: 0, host: '127.0.0.1', demo: true });
const url = `http://127.0.0.1:${servidor.puerto}/api`;
const json = { 'Content-Type': 'application/json' };
const sesion = await fetch(`${url}/sesion`, { method: 'POST', headers: json, body: JSON.stringify({ correo: 'admin@pedidos.local', clave: 'Admin2026' }) });
const headers = { ...json, Authorization: `Bearer ${(await sesion.json()).token}` };
const crear = (ruta, datos) => fetch(url + ruta, { method: 'POST', headers, body: JSON.stringify(datos) }).then((r) => r.json());

const PEDIDOS_PREVIOS = 500;
const producto = await crear('/productos', { nombre: 'Carga', codigo: 'CARGA', precio: 1000, iva: 19, existencias: 1_000_000, minimo: 0 });
const pedido = { clienteId: 1, items: [{ productoId: producto.id, cantidad: 1 }] };
for (let i = 0; i < PEDIDOS_PREVIOS; i++) await crear('/pedidos', pedido);

const escenarios = [
  { nombre: 'Consultar productos', ruta: '/productos' },
  { nombre: 'Listar pedidos', ruta: '/pedidos' },
  { nombre: 'Ver el panel', ruta: '/resumen' },
  { nombre: 'Crear pedido', ruta: '/pedidos', method: 'POST', body: JSON.stringify(pedido) },
];
const resultados = [];
for (const { nombre, ruta, ...resto } of escenarios) {
  const r = await autocannon({ url: url + ruta, connections: 20, duration: 8, headers, ...resto });
  resultados.push({ nombre, porSegundo: Math.round(r.requests.average), p50: r.latency.p50, p97_5: r.latency.p97_5, p99: r.latency.p99, solicitudes: r.requests.total, errores: r.errors + r.non2xx });
}
await servidor.cerrar();
mkdirSync('docs/metricas', { recursive: true });
writeFileSync('docs/metricas/rendimiento.json', JSON.stringify({ conexiones: 20, segundos: 8, pedidosPrevios: PEDIDOS_PREVIOS, resultados }, null, 2));
console.table(resultados);
if (resultados.some((r) => r.errores)) process.exit(1);
