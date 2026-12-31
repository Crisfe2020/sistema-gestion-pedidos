import { DatabaseSync } from 'node:sqlite';

import { ESTADOS_ANTERIORES } from '../nucleo/migracion.js';

const VERSION = 2;
const ROLES = "CHECK (rol IN ('admin','vendedor','repartidor'))";
const COLUMNAS_USUARIO = `id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL ${ROLES}, activo INTEGER NOT NULL, clave TEXT NOT NULL`;

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS usuarios (${COLUMNAS_USUARIO}) STRICT;
CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY, usuarioId INTEGER NOT NULL REFERENCES usuarios(id), expira TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, documento TEXT NOT NULL UNIQUE,
  correo TEXT NOT NULL, telefono TEXT NOT NULL, direccion TEXT NOT NULL, ciudad TEXT NOT NULL, activo INTEGER NOT NULL,
  barrio TEXT NOT NULL DEFAULT '', referencia TEXT NOT NULL DEFAULT '', lat REAL, lng REAL
) STRICT;
CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, codigo TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL,
  precio INTEGER NOT NULL CHECK (precio > 0), iva INTEGER NOT NULL,
  existencias INTEGER NOT NULL CHECK (existencias >= 0), minimo INTEGER NOT NULL, activo INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, numero TEXT NOT NULL, clienteId INTEGER NOT NULL REFERENCES clientes(id),
  estado TEXT NOT NULL, creado TEXT NOT NULL, descuentoPct INTEGER NOT NULL, notas TEXT NOT NULL,
  subtotal INTEGER NOT NULL, descuento INTEGER NOT NULL, iva INTEGER NOT NULL, total INTEGER NOT NULL,
  fechaEntrega TEXT NOT NULL DEFAULT '', prioridad INTEGER NOT NULL DEFAULT 0, rutaId INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS pedido_items (
  pedidoId INTEGER NOT NULL REFERENCES pedidos(id), orden INTEGER NOT NULL,
  productoId INTEGER NOT NULL REFERENCES productos(id), nombre TEXT NOT NULL,
  precio INTEGER NOT NULL, iva INTEGER NOT NULL, cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  codigo TEXT NOT NULL DEFAULT '', observacion TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (pedidoId, orden)
) STRICT;
CREATE TABLE IF NOT EXISTS pedido_historial (
  pedidoId INTEGER NOT NULL REFERENCES pedidos(id), orden INTEGER NOT NULL,
  estado TEXT NOT NULL, fecha TEXT NOT NULL, usuario TEXT NOT NULL, nota TEXT NOT NULL,
  PRIMARY KEY (pedidoId, orden)
) STRICT;
CREATE TABLE IF NOT EXISTS seguimientos (
  id TEXT PRIMARY KEY, pedidoId INTEGER NOT NULL UNIQUE REFERENCES pedidos(id),
  pin TEXT NOT NULL, intentos INTEGER NOT NULL, expira TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS pruebas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pedidoId INTEGER NOT NULL REFERENCES pedidos(id), tipo TEXT NOT NULL,
  imagen TEXT NOT NULL, recibe TEXT NOT NULL, repartidor TEXT NOT NULL, fecha TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS rutas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, fecha TEXT NOT NULL, repartidorId INTEGER NOT NULL REFERENCES usuarios(id),
  vehiculo TEXT NOT NULL, estado TEXT NOT NULL, inicio TEXT NOT NULL, fin TEXT NOT NULL,
  distanciaKm REAL NOT NULL, duracionMin INTEGER NOT NULL, fuente TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS ruta_paradas (
  rutaId INTEGER NOT NULL REFERENCES rutas(id), orden INTEGER NOT NULL, pedidoId INTEGER NOT NULL REFERENCES pedidos(id),
  estado TEXT NOT NULL, km REAL NOT NULL, llegadaMin INTEGER NOT NULL, fecha TEXT NOT NULL, motivo TEXT NOT NULL,
  PRIMARY KEY (rutaId, orden)
) STRICT;
CREATE TABLE IF NOT EXISTS jornadas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, repartidorId INTEGER NOT NULL REFERENCES usuarios(id), inicio TEXT NOT NULL, fin TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS posiciones (
  id INTEGER PRIMARY KEY REFERENCES usuarios(id), lat REAL NOT NULL, lng REAL NOT NULL, precision INTEGER NOT NULL, fecha TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS alertas (
  id INTEGER PRIMARY KEY AUTOINCREMENT, repartidorId INTEGER NOT NULL REFERENCES usuarios(id),
  mensaje TEXT NOT NULL, fecha TEXT NOT NULL, leida INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS notificaciones (
  id INTEGER PRIMARY KEY AUTOINCREMENT, pedidoId INTEGER NOT NULL REFERENCES pedidos(id), tipo TEXT NOT NULL, canal TEXT NOT NULL,
  destino TEXT NOT NULL, mensaje TEXT NOT NULL, estado TEXT NOT NULL, fecha TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS configuracion (
  id INTEGER PRIMARY KEY, empresa TEXT NOT NULL, direccion TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS pedidos_por_dia ON pedidos (fechaEntrega);
CREATE INDEX IF NOT EXISTS rutas_por_dia ON rutas (fecha);
CREATE INDEX IF NOT EXISTS rutas_por_repartidor ON rutas (repartidorId);
CREATE INDEX IF NOT EXISTS jornadas_abiertas ON jornadas (fin);
CREATE INDEX IF NOT EXISTS notificaciones_por_pedido ON notificaciones (pedidoId);
CREATE INDEX IF NOT EXISTS alertas_por_repartidor ON alertas (repartidorId);
`;

const equivalencias = Object.entries(ESTADOS_ANTERIORES);
/** De la versión 1.0 a la 2: rol de repartidor, estados de reparto y datos de entrega. */
const MIGRACION = `
CREATE TABLE usuarios_nueva (${COLUMNAS_USUARIO}) STRICT;
INSERT INTO usuarios_nueva SELECT id, nombre, correo, rol, activo, clave FROM usuarios;
DROP TABLE usuarios;
ALTER TABLE usuarios_nueva RENAME TO usuarios;
ALTER TABLE clientes ADD COLUMN barrio TEXT NOT NULL DEFAULT '';
ALTER TABLE clientes ADD COLUMN referencia TEXT NOT NULL DEFAULT '';
ALTER TABLE clientes ADD COLUMN lat REAL;
ALTER TABLE clientes ADD COLUMN lng REAL;
ALTER TABLE pedidos ADD COLUMN fechaEntrega TEXT NOT NULL DEFAULT '';
ALTER TABLE pedidos ADD COLUMN prioridad INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pedidos ADD COLUMN rutaId INTEGER;
UPDATE pedidos SET fechaEntrega = date(creado, '-5 hours');
ALTER TABLE pedido_items ADD COLUMN codigo TEXT NOT NULL DEFAULT '';
ALTER TABLE pedido_items ADD COLUMN observacion TEXT NOT NULL DEFAULT '';
UPDATE pedido_items SET codigo = (SELECT codigo FROM productos WHERE productos.id = productoId);
${equivalencias.map(([antes, ahora]) => `UPDATE pedidos SET estado = '${ahora}' WHERE estado = '${antes}';
UPDATE pedido_historial SET estado = '${ahora}' WHERE estado = '${antes}';`).join('\n')}
`;

const COLUMNAS = {
  usuarios: ['id', 'nombre', 'correo', 'rol', 'activo', 'clave'],
  sesiones: ['id', 'usuarioId', 'expira'],
  clientes: ['id', 'nombre', 'documento', 'correo', 'telefono', 'direccion', 'ciudad', 'activo', 'barrio', 'referencia', 'lat', 'lng'],
  productos: ['id', 'codigo', 'nombre', 'precio', 'iva', 'existencias', 'minimo', 'activo'],
  pedidos: ['id', 'numero', 'clienteId', 'estado', 'creado', 'descuentoPct', 'notas', 'subtotal', 'descuento', 'iva', 'total', 'fechaEntrega', 'prioridad', 'rutaId'],
  seguimientos: ['id', 'pedidoId', 'pin', 'intentos', 'expira'],
  pruebas: ['id', 'pedidoId', 'tipo', 'imagen', 'recibe', 'repartidor', 'fecha'],
  rutas: ['id', 'fecha', 'repartidorId', 'vehiculo', 'estado', 'inicio', 'fin', 'distanciaKm', 'duracionMin', 'fuente'],
  jornadas: ['id', 'repartidorId', 'inicio', 'fin'],
  posiciones: ['id', 'lat', 'lng', 'precision', 'fecha'],
  alertas: ['id', 'repartidorId', 'mensaje', 'fecha', 'leida'],
  notificaciones: ['id', 'pedidoId', 'tipo', 'canal', 'destino', 'mensaje', 'estado', 'fecha'],
  configuracion: ['id', 'empresa', 'direccion', 'lat', 'lng'],
};
const DETALLES = {
  pedidos: {
    items: { tabla: 'pedido_items', clave: 'pedidoId', columnas: ['productoId', 'codigo', 'nombre', 'precio', 'iva', 'cantidad', 'observacion'] },
    historial: { tabla: 'pedido_historial', clave: 'pedidoId', columnas: ['estado', 'fecha', 'usuario', 'nota'] },
  },
  rutas: {
    paradas: { tabla: 'ruta_paradas', clave: 'rutaId', columnas: ['pedidoId', 'estado', 'km', 'llegadaMin', 'fecha', 'motivo'] },
  },
};
const LOGICAS = ['activo', 'prioridad', 'leida'];

function aObjeto(fila) {
  const objeto = { ...fila };
  for (const columna of LOGICAS) if (columna in objeto) objeto[columna] = objeto[columna] === 1;
  return objeto;
}
const aSql = (valor) => (typeof valor === 'boolean' ? Number(valor) : (valor ?? null));

/** Misma interfaz que AlmacenMemoria. Los nombres de tabla y columna son constantes, nunca datos del usuario. */
export class AlmacenSqlite {
  #db;
  #sentencias = new Map();

  constructor(archivo = ':memory:') {
    this.#db = new DatabaseSync(archivo);
    this.#db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;');
    this.#prepararEsquema();
    this.#db.exec('PRAGMA foreign_keys = ON;');
  }

  #prepararEsquema() {
    const { user_version: version } = this.#db.prepare('PRAGMA user_version').get();
    const existente = this.#db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'pedidos'").get();
    // Las tablas se reemplazan sin claves foráneas activas; si algo falla, la base queda como estaba.
    this.#db.exec('PRAGMA foreign_keys = OFF;');
    this.transaccion(() => {
      if (existente && version < VERSION) this.#db.exec(MIGRACION);
      this.#db.exec(`${ESQUEMA} PRAGMA user_version = ${VERSION};`);
    });
  }

  #sql(texto) {
    if (!this.#sentencias.has(texto)) this.#sentencias.set(texto, this.#db.prepare(texto));
    return this.#sentencias.get(texto);
  }

  #conDetalles(coleccion, objeto) {
    for (const [campo, { tabla, clave, columnas }] of Object.entries(DETALLES[coleccion] ?? {})) {
      const consulta = `SELECT ${columnas.join(', ')} FROM ${tabla} WHERE ${clave} = ? ORDER BY orden`;
      objeto[campo] = this.#sql(consulta).all(objeto.id).map((fila) => ({ ...fila }));
    }
    return objeto;
  }

  /** Lista filas sin detalles (líneas, historial, paradas); `obtener` y `filtrar` los traen. */
  listar(coleccion) {
    return this.#sql(`SELECT * FROM ${coleccion} ORDER BY id`).all().map(aObjeto);
  }

  obtener(coleccion, id) {
    return this.buscar(coleccion, 'id', id);
  }

  buscar(coleccion, campo, valor) {
    return this.filtrar(coleccion, campo, valor)[0];
  }

  /** Filas completas, con sus detalles, cuyo campo es igual al valor. */
  filtrar(coleccion, campo, valor) {
    if (!COLUMNAS[coleccion].includes(campo)) throw new Error(`Columna desconocida: ${campo}`);
    const filas = this.#sql(`SELECT * FROM ${coleccion} WHERE ${campo} = ? ORDER BY id`).all(valor);
    return filas.map((fila) => this.#conDetalles(coleccion, aObjeto(fila)));
  }

  guardar(coleccion, fila) {
    const columnas = COLUMNAS[coleccion];
    const cambios = columnas.slice(1).map((c) => `${c} = excluded.${c}`).join(', ');
    const { id } = this.#sql(
      `INSERT INTO ${coleccion} (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})
       ON CONFLICT(id) DO UPDATE SET ${cambios} RETURNING id`,
    ).get(...columnas.map((c) => aSql(fila[c])));
    this.#guardarDetalles(coleccion, id, fila);
    return this.obtener(coleccion, id);
  }

  #guardarDetalles(coleccion, id, fila) {
    this.#borrarDetalles(coleccion, id);
    for (const [campo, { tabla, clave, columnas }] of Object.entries(DETALLES[coleccion] ?? {})) {
      const insertar = this.#sql(
        `INSERT INTO ${tabla} (${clave}, orden, ${columnas.join(', ')}) VALUES (?, ?, ${columnas.map(() => '?').join(', ')})`,
      );
      fila[campo].forEach((detalle, orden) => insertar.run(id, orden, ...columnas.map((c) => detalle[c])));
    }
  }

  #borrarDetalles(coleccion, id) {
    for (const { tabla, clave } of Object.values(DETALLES[coleccion] ?? {})) this.#sql(`DELETE FROM ${tabla} WHERE ${clave} = ?`).run(id);
  }

  eliminar(coleccion, id) {
    this.#borrarDetalles(coleccion, id);
    this.#sql(`DELETE FROM ${coleccion} WHERE id = ?`).run(id);
  }

  transaccion(accion) {
    this.#db.exec('BEGIN IMMEDIATE');
    try {
      const resultado = accion();
      this.#db.exec('COMMIT');
      return resultado;
    } catch (error) {
      this.#db.exec('ROLLBACK');
      throw error;
    }
  }

  cerrar() {
    this.#db.close();
  }
}
