import { createServer } from 'node:http';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { AlmacenMemoria } from '../../nucleo/almacen-memoria.js';
import { sembrarDemo } from '../../nucleo/semilla.js';
import { ServicioPedidos } from '../../nucleo/servicio.js';
import { crearGeocodificador, crearMatriz, enviarAvisos } from '../../servidor/externos.js';

let tercero, base, responder, recibidas;
beforeEach(async () => {
  recibidas = [];
  tercero = createServer(async (req, res) => {
    let cuerpo = '';
    for await (const parte of req) cuerpo += parte;
    recibidas.push({ url: decodeURIComponent(req.url), cuerpo: cuerpo && JSON.parse(cuerpo) });
    const { estado = 200, json = {} } = responder(req);
    res.writeHead(estado, { 'Content-Type': 'application/json' }).end(JSON.stringify(json));
  });
  await new Promise((listo) => tercero.listen(0, '127.0.0.1', listo));
  base = `http://127.0.0.1:${tercero.address().port}`;
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  tercero.close();
  vi.restoreAllMocks();
});
const PUNTOS = [{ lat: 4.6, lng: -74 }, { lat: 4.7, lng: -74.1 }];

it('OSRM: convierte a minutos y kilómetros, y ante un fallo devuelve la estimación', async () => {
  responder = () => ({ json: { durations: [[0, 120], [180, 0]], distances: [[0, 1500], [2000, 0]] } });
  expect(await crearMatriz(base)(PUNTOS)).toEqual({ min: [[0, 2], [3, 0]], km: [[0, 1.5], [2, 0]], fuente: 'calles' });
  expect(recibidas[0].url).toContain('/table/v1/driving/-74,4.6;-74.1,4.7');
  responder = () => ({ estado: 500 });
  expect(await crearMatriz(base)(PUNTOS)).toBeUndefined();
  responder = () => ({ json: { durations: [[0, null], [1, 0]], distances: [[0, 1], [1, 0]] } });
  expect(await crearMatriz(base)(PUNTOS)).toBeUndefined();
  expect(crearMatriz(undefined)).toBeUndefined();
});

it('Nominatim: busca en Colombia y tolera que no responda', async () => {
  responder = () => ({ json: [{ lat: '4.63', lon: '-74.07', display_name: 'Carrera 15' }] });
  const buscar = crearGeocodificador(base);
  expect(await buscar({ direccion: 'Carrera 15 # 42-10', barrio: 'Teusaquillo', ciudad: 'Bogotá' })).toEqual([{ lat: 4.63, lng: -74.07, nombre: 'Carrera 15' }]);
  expect(recibidas[0].url).toMatch(/q=Carrera\+15\+42-10,\+Teusaquillo,\+Bogotá.*countrycodes=co/);
  responder = () => ({ estado: 503 });
  expect(await crearGeocodificador(base)({ direccion: 'x' })).toEqual([]);
  expect(crearGeocodificador('')).toBeUndefined();
});

it('envía los avisos pendientes una vez, con el enlace del cliente', async () => {
  const almacen = new AlmacenMemoria();
  await sembrarDemo(almacen);
  const servicio = new ServicioPedidos(almacen);
  responder = () => ({ estado: recibidas.length === 1 ? 200 : 500 });
  servicio.notificar(almacen.obtener('pedidos', 3), 'despacho');
  servicio.notificar(almacen.obtener('pedidos', 5), 'despacho');
  enviarAvisos({ almacen, servicio, avisosUrl: base, urlPublica: 'https://pedidos.example' });
  await vi.waitFor(() => expect(almacen.listar('notificaciones').map((n) => n.estado)).toEqual(['enviada', 'error']));
  const { id } = almacen.buscar('seguimientos', 'pedidoId', 3);
  expect(recibidas[0].cuerpo).toMatchObject({ canal: 'whatsapp', destino: '573005550103', tipo: 'despacho' });
  expect(recibidas[0].cuerpo.mensaje).toContain(`https://pedidos.example/#/seguimiento/${id}`);
  servicio.emitir({});
  await new Promise((listo) => { setTimeout(listo, 50); });
  expect(recibidas).toHaveLength(2);
});
