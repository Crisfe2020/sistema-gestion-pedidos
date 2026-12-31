import { DatabaseSync } from 'node:sqlite';

const ESQUEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS usuarios (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, correo TEXT NOT NULL UNIQUE,
  rol TEXT NOT NULL CHECK (rol IN ('admin','vendedor')), activo INTEGER NOT NULL, clave TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS sesiones (
  id TEXT PRIMARY KEY, usuarioId INTEGER NOT NULL REFERENCES usuarios(id), expira TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS clientes (
  id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, documento TEXT NOT NULL UNIQUE,
  correo TEXT NOT NULL, telefono TEXT NOT NULL, direccion TEXT NOT NULL, ciudad TEXT NOT NULL, activo INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS productos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, codigo TEXT NOT NULL UNIQUE, nombre TEXT NOT NULL,
  precio INTEGER NOT NULL CHECK (precio > 0), iva INTEGER NOT NULL,
  existencias INTEGER NOT NULL CHECK (existencias >= 0), minimo INTEGER NOT NULL, activo INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY AUTOINCREMENT, numero TEXT NOT NULL, clienteId INTEGER NOT NULL REFERENCES clientes(id),
  estado TEXT NOT NULL, creado TEXT NOT NULL, descuentoPct INTEGER NOT NULL, notas TEXT NOT NULL,
  subtotal INTEGER NOT NULL, descuento INTEGER NOT NULL, iva INTEGER NOT NULL, total INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS pedido_items (
  pedidoId INTEGER NOT NULL REFERENCES pedidos(id), orden INTEGER NOT NULL,
  productoId INTEGER NOT NULL REFERENCES productos(id), nombre TEXT NOT NULL,
  precio INTEGER NOT NULL, iva INTEGER NOT NULL, cantidad INTEGER NOT NULL CHECK (cantidad > 0),
  PRIMARY KEY (pedidoId, orden)
) STRICT;
CREATE TABLE IF NOT EXISTS pedido_historial (
  pedidoId INTEGER NOT NULL REFERENCES pedidos(id), orden INTEGER NOT NULL,
  estado TEXT NOT NULL, fecha TEXT NOT NULL, usuario TEXT NOT NULL, nota TEXT NOT NULL,
  PRIMARY KEY (pedidoId, orden)
) STRICT;
`;

const COLUMNAS = {
  usuarios: ['id', 'nombre', 'correo', 'rol', 'activo', 'clave'],
  sesiones: ['id', 'usuarioId', 'expira'],
  clientes: ['id', 'nombre', 'documento', 'correo', 'telefono', 'direccion', 'ciudad', 'activo'],
  productos: ['id', 'codigo', 'nombre', 'precio', 'iva', 'existencias', 'minimo', 'activo'],
  pedidos: ['id', 'numero', 'clienteId', 'estado', 'creado', 'descuentoPct', 'notas', 'subtotal', 'descuento', 'iva', 'total'],
};
const DETALLES = {
  items: { tabla: 'pedido_items', columnas: ['productoId', 'nombre', 'precio', 'iva', 'cantidad'] },
  historial: { tabla: 'pedido_historial', columnas: ['estado', 'fecha', 'usuario', 'nota'] },
};

const aObjeto = (fila) => ('activo' in fila ? { ...fila, activo: fila.activo === 1 } : { ...fila });
const aSql = (valor) => (typeof valor === 'boolean' ? Number(valor) : (valor ?? null));

/** Misma interfaz que AlmacenMemoria. Los nombres de tabla y columna son constantes, nunca datos del usuario. */
export class AlmacenSqlite {
  #db;
  #sentencias = new Map();

  constructor(archivo = ':memory:') {
    this.#db = new DatabaseSync(archivo);
    this.#db.exec(ESQUEMA);
  }

  #sql(texto) {
    if (!this.#sentencias.has(texto)) this.#sentencias.set(texto, this.#db.prepare(texto));
    return this.#sentencias.get(texto);
  }

  #conDetalles(pedido) {
    for (const [campo, { tabla, columnas }] of Object.entries(DETALLES)) {
      const consulta = `SELECT ${columnas.join(', ')} FROM ${tabla} WHERE pedidoId = ? ORDER BY orden`;
      pedido[campo] = this.#sql(consulta).all(pedido.id).map((fila) => ({ ...fila }));
    }
    return pedido;
  }

  /** Los pedidos se listan sin líneas ni historial; `obtener` los trae completos. */
  listar(coleccion) {
    return this.#sql(`SELECT * FROM ${coleccion}`).all().map(aObjeto);
  }

  obtener(coleccion, id) {
    return this.buscar(coleccion, 'id', id);
  }

  buscar(coleccion, campo, valor) {
    if (!COLUMNAS[coleccion].includes(campo)) throw new Error(`Columna desconocida: ${campo}`);
    const fila = this.#sql(`SELECT * FROM ${coleccion} WHERE ${campo} = ?`).get(valor);
    if (!fila) return undefined;
    return coleccion === 'pedidos' ? this.#conDetalles(aObjeto(fila)) : aObjeto(fila);
  }

  guardar(coleccion, fila) {
    const columnas = COLUMNAS[coleccion];
    const cambios = columnas.slice(1).map((c) => `${c} = excluded.${c}`).join(', ');
    const { id } = this.#sql(
      `INSERT INTO ${coleccion} (${columnas.join(', ')}) VALUES (${columnas.map(() => '?').join(', ')})
       ON CONFLICT(id) DO UPDATE SET ${cambios} RETURNING id`,
    ).get(...columnas.map((c) => aSql(fila[c])));
    if (coleccion === 'pedidos') this.#guardarDetalles(id, fila);
    return this.obtener(coleccion, id);
  }

  #guardarDetalles(id, pedido) {
    for (const [campo, { tabla, columnas }] of Object.entries(DETALLES)) {
      this.#sql(`DELETE FROM ${tabla} WHERE pedidoId = ?`).run(id);
      const insertar = this.#sql(
        `INSERT INTO ${tabla} (pedidoId, orden, ${columnas.join(', ')}) VALUES (?, ?, ${columnas.map(() => '?').join(', ')})`,
      );
      pedido[campo].forEach((detalle, orden) => insertar.run(id, orden, ...columnas.map((c) => detalle[c])));
    }
  }

  eliminar(coleccion, id) {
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
