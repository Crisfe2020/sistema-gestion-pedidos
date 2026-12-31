import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { crearApp } from '../../servidor/app.js';
import { iniciarServidor } from '../../servidor/iniciar.js';

const carpeta = mkdtempSync(join(tmpdir(), 'pedidos-'));
const opciones = { archivo: join(carpeta, 'datos', 'prueba.db'), puerto: 0, host: '127.0.0.1', demo: true };
let servidor, base, token;

async function pedir(metodo, ruta, cuerpo, cabeceras = {}) {
  const respuesta = await fetch(`${base}/api${ruta}`, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...cabeceras },
    body: cuerpo === undefined ? undefined : typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
  return { estado: respuesta.status, cabeceras: respuesta.headers, json: await respuesta.json().catch(() => null) };
}

beforeAll(async () => {
  servidor = await iniciarServidor(opciones);
  base = `http://127.0.0.1:${servidor.puerto}`;
  token = (await pedir('POST', '/sesion', { correo: 'admin@pedidos.local', clave: 'Admin2026' })).json.token;
});
afterAll(async () => {
  await servidor.cerrar();
  rmSync(carpeta, { recursive: true, force: true });
});

describe('API HTTP', () => {
  it('informa su salud y envía cabeceras de seguridad', async () => {
    const { json, cabeceras } = await pedir('GET', '/salud');
    expect(json).toEqual({ estado: 'ok', demo: true });
    expect(cabeceras.get('content-security-policy')).toContain("default-src 'self'");
    expect(cabeceras.get('x-content-type-options')).toBe('nosniff');
    expect(cabeceras.has('x-powered-by')).toBe(false);
  });
  it('responde 401 sin sesión', async () => {
    expect((await pedir('GET', '/pedidos', undefined, { Authorization: '' })).estado).toBe(401);
  });
  it('crea, consulta y avanza un pedido', async () => {
    const creado = await pedir('POST', '/pedidos', { clienteId: 1, items: [{ productoId: 2, cantidad: 3 }] });
    expect(creado).toMatchObject({ estado: 201, json: { total: 21_600, estado: 'pendiente' } });
    const ruta = `/pedidos/${creado.json.id}`;
    expect((await pedir('POST', `${ruta}/estado`, { estado: 'en_preparacion' })).json.estado).toBe('en_preparacion');
    expect((await pedir('GET', ruta)).json.historial).toHaveLength(2);
  });
  it('la ruta manda sobre un id distinto en el cuerpo', async () => {
    const { json } = await pedir('PUT', '/clientes/2', { id: 1, nombre: 'Cambiado', documento: '900234567-2' });
    expect(json).toMatchObject({ id: 2, nombre: 'Cambiado' });
  });
  it('trata un intento de inyección como texto', async () => {
    const { estado, json } = await pedir('GET', `/clientes?texto=${encodeURIComponent("' OR 1=1; DROP TABLE clientes;--")}`);
    expect({ estado, json }).toEqual({ estado: 200, json: [] });
    expect((await pedir('GET', '/clientes')).json.length).toBeGreaterThan(0);
  });
  it('rechaza JSON dañado, cuerpos grandes y rutas inexistentes', async () => {
    expect((await pedir('POST', '/clientes', '{mal')).estado).toBe(400);
    expect((await pedir('POST', '/clientes', { nombre: 'x'.repeat(200_000) })).estado).toBe(413);
    expect(await pedir('GET', '/nada')).toMatchObject({ estado: 404, json: { error: 'Esa ruta no existe.' } });
  });
  it('solo permite CORS a orígenes autorizados', async () => {
    const previa = (origen) => pedir('OPTIONS', '/pedidos', undefined, { Origin: origen });
    expect((await previa('http://localhost')).cabeceras.get('access-control-allow-origin')).toBe('http://localhost');
    expect((await previa('https://malo.example')).cabeceras.has('access-control-allow-origin')).toBe(false);
  });
  it('dos ventas simultáneas no superan las existencias', async () => {
    const vender = () => pedir('POST', '/pedidos', { clienteId: 1, items: [{ productoId: 5, cantidad: 30 }] });
    const estados = (await Promise.all([vender(), vender()])).map((r) => r.estado).sort();
    expect(estados).toEqual([201, 409]);
  });
  it('RNF-01: el canal en vivo avisa sin enviar datos y respeta los permisos', async () => {
    const sinPermiso = await fetch(`${base}/api/eventos`);
    expect(sinPermiso.status).toBe(401);
    expect((await fetch(`${base}/api/seguimiento/inventado/eventos`)).status).toBe(404);
    const canal = await fetch(`${base}/api/eventos`, { headers: { Authorization: `Bearer ${token}` } });
    expect(canal.headers.get('content-type')).toContain('text/event-stream');
    const lector = canal.body.pipeThrough(new TextDecoderStream()).getReader();
    let recibido = (await lector.read()).value;
    const inicio = performance.now();
    await pedir('POST', '/pedidos', { clienteId: 1, items: [{ productoId: 2, cantidad: 1 }] });
    while (!recibido.includes('data:')) recibido += (await lector.read()).value;
    expect(performance.now() - inicio).toBeLessThan(1000);
    expect(recibido).toBe(': conectado\n\ndata: cambio\n\n');
    await lector.cancel();
  });
  it('conserva los datos al reiniciar', async () => {
    const antes = (await pedir('GET', '/pedidos')).json.total;
    await servidor.cerrar();
    servidor = await iniciarServidor(opciones);
    base = `http://127.0.0.1:${servidor.puerto}`;
    expect((await pedir('GET', '/pedidos')).json.total).toBe(antes);
  });
  it('avisa si el puerto está ocupado', async () => {
    await expect(iniciarServidor({ ...opciones, archivo: ':memory:', puerto: servidor.puerto })).rejects.toMatchObject({ code: 'EADDRINUSE' });
  });
  it('en producción crea solo el administrador indicado', async () => {
    const otro = await iniciarServidor({ archivo: ':memory:', puerto: 0, host: '127.0.0.1', admin: { correo: 'jefe@x.co', clave: 'Segura2026' } });
    const entrar = (correo, clave) => fetch(`http://127.0.0.1:${otro.puerto}/api/sesion`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo, clave }) });
    expect((await entrar('jefe@x.co', 'Segura2026')).status).toBe(200);
    expect((await entrar('admin@pedidos.local', 'Admin2026')).status).toBe(401);
    await otro.cerrar();
  });
  it('no revela el detalle de un error interno', async () => {
    const registro = vi.spyOn(console, 'error').mockImplementation(() => {});
    const app = crearApp({ ejecutar: () => Promise.reject(new Error('secreto')) }).listen(0, '127.0.0.1');
    await new Promise((listo) => app.once('listening', listo));
    const respuesta = await fetch(`http://127.0.0.1:${app.address().port}/api/resumen`);
    expect(respuesta.status).toBe(500);
    expect(await respuesta.text()).not.toContain('secreto');
    expect(registro).toHaveBeenCalledOnce();
    app.close();
  });
});
