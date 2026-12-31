import { ErrorDominio } from './errores.js';
import { estimarLlegadas } from './geo.js';
import { RUTA } from './reglas.js';
import { ServicioBase } from './servicio-base.js';

/** Vista pública de un solo pedido. Se arma campo por campo para no filtrar datos de la ruta. */
export class Seguimiento extends ServicioBase {
  exigirVigente(token) {
    const seguimiento = this.almacen.obtener('seguimientos', String(token));
    if (!seguimiento || seguimiento.expira < this.ahora().toISOString()) {
      throw new ErrorDominio('Este enlace no existe o ya venció.', 404);
    }
    return seguimiento;
  }

  verSeguimiento({ token }) {
    const { pedidoId, pin } = this.exigirVigente(token);
    const pedido = this.almacen.obtener('pedidos', pedidoId);
    const etapa = RUTA.indexOf(pedido.estado);
    return {
      empresa: this.configuracion().empresa,
      numero: pedido.numero,
      estado: pedido.estado,
      fechaEntrega: pedido.fechaEntrega,
      etapas: RUTA.map((estado, i) => ({
        estado,
        fecha: i <= etapa ? (pedido.historial.findLast((h) => h.estado === estado)?.fecha ?? null) : null,
      })),
      productos: pedido.items.map(({ nombre, cantidad }) => ({ nombre, cantidad })),
      entrega: pedido.estado === 'en_ruta' && pedido.rutaId ? this.#entrega(pedido, pin) : null,
    };
  }

  #entrega(pedido, pin) {
    const ruta = this.almacen.obtener('rutas', pedido.rutaId);
    const abiertas = ruta.paradas.filter((p) => ['pendiente', 'en_camino'].includes(p.estado));
    const turno = abiertas.findIndex((p) => p.pedidoId === pedido.id);
    const puntos = abiertas.slice(0, turno + 1).map((p) => this.#lugar(this.almacen.obtener('pedidos', p.pedidoId)));
    const posicion = this.almacen.obtener('posiciones', ruta.repartidorId);
    return {
      pin,
      repartidor: this.almacen.obtener('usuarios', ruta.repartidorId).nombre.split(' ')[0],
      entregasAntes: turno,
      minutos: estimarLlegadas(posicion ?? this.configuracion(), puntos, this.ahora()).at(-1),
      destino: puntos.at(-1),
      posicion: posicion ? { lat: posicion.lat, lng: posicion.lng, fecha: posicion.fecha } : null,
    };
  }

  #lugar({ clienteId }) {
    const { lat, lng } = this.almacen.obtener('clientes', clienteId);
    return lat === null ? null : { lat, lng };
  }
}
