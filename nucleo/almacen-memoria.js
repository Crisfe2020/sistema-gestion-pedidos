import { migrarDatos } from './migracion.js';

const COLECCIONES = [
  'usuarios', 'sesiones', 'clientes', 'productos', 'pedidos', 'seguimientos', 'pruebas',
  'rutas', 'jornadas', 'posiciones', 'alertas', 'notificaciones', 'configuracion',
];

function vacio() {
  return { secuencias: {}, ...Object.fromEntries(COLECCIONES.map((c) => [c, {}])) };
}

/**
 * Almacén en memoria. Con `persistencia` ({leer, escribir}) conserva los datos
 * en el dispositivo; así funcionan la app móvil y la demostración web.
 */
export class AlmacenMemoria {
  #datos;
  #persistencia;
  #enTransaccion = false;

  constructor(persistencia) {
    this.#persistencia = persistencia;
    this.recargar();
  }

  recargar() {
    const guardado = this.#persistencia?.leer();
    this.#datos = guardado ? { ...vacio(), ...migrarDatos(JSON.parse(guardado)) } : vacio();
  }

  /** Los pedidos se listan sin líneas ni historial; `obtener` y `filtrar` los traen completos. */
  listar(coleccion) {
    const filas = Object.values(this.#datos[coleccion]);
    if (coleccion === 'pedidos') return filas.map(({ items: _items, historial: _historial, ...pedido }) => pedido);
    return structuredClone(filas);
  }

  obtener(coleccion, id) {
    return structuredClone(this.#datos[coleccion][id]);
  }

  buscar(coleccion, campo, valor) {
    return this.filtrar(coleccion, campo, valor)[0];
  }

  /** Filas completas, con sus detalles, cuyo campo es igual al valor. */
  filtrar(coleccion, campo, valor) {
    return structuredClone(Object.values(this.#datos[coleccion]).filter((fila) => fila[campo] === valor));
  }

  guardar(coleccion, fila) {
    const copia = structuredClone(fila);
    if (copia.id === undefined) {
      copia.id = (this.#datos.secuencias[coleccion] ?? 0) + 1;
      this.#datos.secuencias[coleccion] = copia.id;
    }
    this.#datos[coleccion][copia.id] = copia;
    this.#persistir();
    return structuredClone(copia);
  }

  eliminar(coleccion, id) {
    delete this.#datos[coleccion][id];
    this.#persistir();
  }

  transaccion(accion) {
    const respaldo = structuredClone(this.#datos);
    this.#enTransaccion = true;
    try {
      const resultado = accion();
      this.#enTransaccion = false;
      this.#persistir();
      return resultado;
    } catch (error) {
      this.#datos = respaldo;
      throw error;
    } finally {
      this.#enTransaccion = false;
    }
  }

  #persistir() {
    if (!this.#enTransaccion) this.#persistencia?.escribir(JSON.stringify(this.#datos));
  }
}
