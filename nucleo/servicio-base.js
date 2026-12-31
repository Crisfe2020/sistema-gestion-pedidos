import { numeroWhatsApp } from './direcciones.js';
import { ErrorDominio } from './errores.js';
import * as reglas from './reglas.js';
import { nuevoToken } from './seguridad.js';

const HORA = 60 * 60 * 1000;
const VIGENCIA = 7 * 24 * HORA;

export const normalizar = (valor) => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const MENSAJES = {
  despacho: (pedido) => `Tu pedido ${pedido.numero} salió a despacho. Sigue la entrega en vivo aquí:`,
  cerca: (pedido) => `El repartidor de tu pedido ${pedido.numero} está por llegar. Ten a la mano el código de entrega:`,
};

/** Acceso a datos y reglas que comparten la oficina, el reparto y el seguimiento. */
export class ServicioBase {
  constructor(contexto) {
    Object.assign(this, contexto);
  }

  exigir(coleccion, id) {
    const fila = this.almacen.obtener(coleccion, reglas.entero(id, 'El identificador', { min: 1 }));
    if (!fila) throw new ErrorDominio('No encontramos ese registro.', 404);
    return fila;
  }

  exigirActivo(coleccion, id) {
    const fila = this.exigir(coleccion, id);
    if (!fila.activo) throw new ErrorDominio('Ese registro fue eliminado.', 404);
    return fila;
  }

  exigirUnico(coleccion, campo, fila, mensaje) {
    const otra = this.almacen.buscar(coleccion, campo, fila[campo]);
    if (otra && otra.id !== fila.id) throw new ErrorDominio(mensaje, 409);
  }

  /** Borrado lógico: los pedidos anteriores conservan sus referencias. */
  desactivar(coleccion, id) {
    this.almacen.guardar(coleccion, { ...this.exigirActivo(coleccion, id), activo: false });
    return { ok: true };
  }

  activos(coleccion, texto, campos) {
    const buscado = normalizar(texto);
    return this.almacen
      .listar(coleccion)
      .filter((fila) => fila.activo && normalizar(campos.map((c) => fila[c]).join(' ')).includes(buscado))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  registrarEstado(pedido, estado, usuario, nota = '', fecha = this.ahora().toISOString()) {
    if (!reglas.puedeCambiar(pedido.estado, estado)) {
      throw new ErrorDominio(`${pedido.numero} está en «${reglas.NOMBRE_ESTADO[pedido.estado]}» y no admite ese cambio.`, 409);
    }
    // Tras la entrega el enlace dura una hora más, para que el cliente vea la confirmación.
    if (['entregado', 'cancelado'].includes(estado)) this.vencerSeguimiento(pedido.id);
    const historial = [...pedido.historial, { estado, fecha, usuario: usuario.nombre, nota }];
    return this.almacen.guardar('pedidos', { ...pedido, estado, historial });
  }

  /* ---------- Enlace del cliente ---------- */

  #vigenciaDe(pedido) {
    return new Date(new Date(pedido.fechaEntrega).getTime() + VIGENCIA).toISOString();
  }

  crearSeguimiento(pedido) {
    const pin = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10_000).padStart(4, '0');
    this.almacen.guardar('seguimientos', { id: nuevoToken(), pedidoId: pedido.id, pin, intentos: 0, expira: this.#vigenciaDe(pedido) });
  }

  extenderSeguimiento(pedido) {
    const seguimiento = this.almacen.buscar('seguimientos', 'pedidoId', pedido.id);
    if (seguimiento) this.almacen.guardar('seguimientos', { ...seguimiento, intentos: 0, expira: this.#vigenciaDe(pedido) });
    else this.crearSeguimiento(pedido);
  }

  vencerSeguimiento(pedidoId) {
    const seguimiento = this.almacen.buscar('seguimientos', 'pedidoId', pedidoId);
    if (seguimiento) this.almacen.guardar('seguimientos', { ...seguimiento, expira: new Date(this.ahora().getTime() + HORA).toISOString() });
  }

  /* ---------- Rutas ---------- */

  /** Saca un pedido de su ruta; una ruta sin paradas se elimina. */
  quitarDeRuta(pedido) {
    const ruta = pedido.rutaId && this.almacen.obtener('rutas', pedido.rutaId);
    if (!ruta || ruta.estado === 'finalizada') return;
    const paradas = ruta.paradas.filter((p) => p.pedidoId !== pedido.id);
    if (paradas.length) this.almacen.guardar('rutas', { ...ruta, paradas });
    else this.almacen.eliminar('rutas', ruta.id);
    this.alertar(ruta.repartidorId, `Se retiró ${pedido.numero} de tu ruta.`);
  }

  alertar(repartidorId, mensaje) {
    this.almacen.guardar('alertas', { repartidorId, mensaje, fecha: this.ahora().toISOString(), leida: false });
  }

  /** Deja el aviso en la bandeja de salida; el servidor lo envía o la oficina lo manda por WhatsApp. */
  notificar(pedido, tipo) {
    const { telefono, correo } = this.almacen.obtener('clientes', pedido.clienteId);
    const celular = numeroWhatsApp(telefono);
    this.almacen.guardar('notificaciones', {
      pedidoId: pedido.id,
      tipo,
      canal: celular ? 'whatsapp' : correo ? 'correo' : 'ninguno',
      destino: celular ?? correo,
      mensaje: MENSAJES[tipo](pedido),
      estado: celular || correo ? 'pendiente' : 'sin_contacto',
      fecha: this.ahora().toISOString(),
    });
  }

  avisarCambio(pedidos, repartidores = []) {
    const deRutas = pedidos.map((p) => p.rutaId && this.almacen.obtener('rutas', p.rutaId)?.repartidorId);
    this.emitir({ pedidos: pedidos.map((p) => p.id), repartidores: [...new Set([...repartidores, ...deRutas])].filter(Boolean) });
  }

  configuracion() {
    return this.almacen.obtener('configuracion', 1) ?? { id: 1, empresa: 'Gestión de Pedidos', direccion: '', lat: 4.6533, lng: -74.0836 };
  }
}
