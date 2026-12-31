import { mkdtempSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { AlmacenMemoria } from '../../nucleo/almacen-memoria.js';
import { AlmacenSqlite } from '../../servidor/almacen-sqlite.js';

// Esquema publicado en la versión 1.0.
const V1 = `
CREATE TABLE usuarios (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE, rol TEXT NOT NULL CHECK (rol IN ('admin','vendedor')), activo INTEGER NOT NULL, clave TEXT NOT NULL) STRICT;
CREATE TABLE sesiones (id TEXT PRIMARY KEY, usuarioId INTEGER NOT NULL REFERENCES usuarios(id), expira TEXT NOT NULL) STRICT;
CREATE TABLE clientes (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, documento TEXT NOT NULL UNIQUE, correo TEXT NOT NULL, telefono TEXT NOT NULL, direccion TEXT NOT NULL, ciudad TEXT NOT NULL, activo INTEGER NOT NULL) STRICT;
CREATE TABLE productos (id INTEGER PRIMARY KEY AUTOINCREMENT, codigo TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL, precio INTEGER NOT NULL CHECK (precio > 0), iva INTEGER NOT NULL, existencias INTEGER NOT NULL CHECK (existencias >= 0), minimo INTEGER NOT NULL, activo INTEGER NOT NULL) STRICT;
CREATE TABLE pedidos (id INTEGER PRIMARY KEY AUTOINCREMENT, numero TEXT NOT NULL, clienteId INTEGER NOT NULL REFERENCES clientes(id), estado TEXT NOT NULL, creado TEXT NOT NULL, descuentoPct INTEGER NOT NULL, notas TEXT NOT NULL, subtotal INTEGER NOT NULL, descuento INTEGER NOT NULL, iva INTEGER NOT NULL, total INTEGER NOT NULL) STRICT;
CREATE TABLE pedido_items (pedidoId INTEGER NOT NULL REFERENCES pedidos(id), orden INTEGER NOT NULL, productoId INTEGER NOT NULL REFERENCES productos(id), nombre TEXT NOT NULL, precio INTEGER NOT NULL, iva INTEGER NOT NULL, cantidad INTEGER NOT NULL CHECK (cantidad > 0), PRIMARY KEY (pedidoId, orden)) STRICT;
CREATE TABLE pedido_historial (pedidoId INTEGER NOT NULL REFERENCES pedidos(id), orden INTEGER NOT NULL, estado TEXT NOT NULL, fecha TEXT NOT NULL, usuario TEXT NOT NULL, nota TEXT NOT NULL, PRIMARY KEY (pedidoId, orden)) STRICT;
INSERT INTO usuarios VALUES (1, 'Ana', 'ana@x.co', 'admin', 1, 'hash');
INSERT INTO sesiones VALUES ('s', 1, '2099');
INSERT INTO clientes VALUES (1, 'Tienda', '9', '', '', 'Cra 1', 'Cali', 1);
INSERT INTO productos VALUES (1, 'CAF', 'Café', 100, 0, 5, 0, 1);
INSERT INTO pedidos VALUES (1, 'PED-00001', 1, 'confirmado', '2026-03-11T03:00:00.000Z', 0, '', 100, 0, 0, 100), (2, 'PED-00002', 1, 'enviado', '2026-03-11T15:00:00.000Z', 0, '', 100, 0, 0, 100);
INSERT INTO pedido_items VALUES (1, 0, 1, 'Café', 100, 0, 1), (2, 0, 1, 'Café', 100, 0, 1);
INSERT INTO pedido_historial VALUES (1, 0, 'confirmado', '2026', 'Ana', ''), (2, 0, 'enviado', '2026', 'Ana', '');
`;

function comprobar(almacen) {
  expect(almacen.obtener('pedidos', 1)).toMatchObject({ estado: 'en_preparacion', fechaEntrega: '2026-03-10', prioridad: false, rutaId: null, items: [{ codigo: 'CAF', observacion: '' }], historial: [{ estado: 'en_preparacion' }] });
  expect(almacen.obtener('pedidos', 2)).toMatchObject({ estado: 'en_ruta', fechaEntrega: '2026-03-11' });
  expect(almacen.obtener('clientes', 1)).toMatchObject({ nombre: 'Tienda', barrio: '', lat: null });
  expect(almacen.guardar('usuarios', { nombre: 'R', correo: 'r@x.co', rol: 'repartidor', activo: true, clave: 'h' }).id).toBe(2);
}

it('actualiza una base SQLite de la versión 1.0 sin perder datos', () => {
  const carpeta = mkdtempSync(join(tmpdir(), 'pedidos-v1-'));
  const archivo = join(carpeta, 'v1.db');
  const vieja = new DatabaseSync(archivo);
  vieja.exec(V1);
  vieja.close();
  const almacen = new AlmacenSqlite(archivo);
  comprobar(almacen);
  expect(almacen.obtener('sesiones', 's').usuarioId).toBe(1);
  almacen.cerrar();
  const reabierta = new AlmacenSqlite(archivo);
  expect(reabierta.listar('usuarios')).toHaveLength(2);
  reabierta.cerrar();
  rmSync(carpeta, { recursive: true });
});

it('actualiza los datos guardados en el navegador por la versión 1.0', () => {
  const pedido = (id, estado, creado) => ({ id, numero: `PED-0000${id}`, clienteId: 1, estado, creado, items: [{ productoId: 1, nombre: 'Café', cantidad: 1 }], historial: [{ estado }] });
  const guardado = JSON.stringify({
    secuencias: { usuarios: 1 }, usuarios: { 1: { id: 1 } }, sesiones: {}, productos: { 1: { id: 1, codigo: 'CAF' } },
    clientes: { 1: { id: 1, nombre: 'Tienda' } },
    pedidos: { 1: pedido(1, 'confirmado', '2026-03-11T03:00:00.000Z'), 2: pedido(2, 'enviado', '2026-03-11T15:00:00.000Z') },
  });
  comprobar(new AlmacenMemoria({ leer: () => guardado, escribir: () => {} }));
});
