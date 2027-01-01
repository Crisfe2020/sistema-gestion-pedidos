import { ErrorDominio } from './errores.js';
import { diaDe } from './fechas.js';
import { distancia, estimarLlegadas } from './geo.js';
import * as reglas from './reglas.js';
import { ServicioBase } from './servicio-base.js';

const CERCA_KM = 1.5;
const MAX_INTENTOS_PIN = 5;
const DIA = 24 * 60 * 60 * 1000;
const MAX_IMAGEN = 550_000;
const abierta = (parada) => ['pendiente', 'en_camino'].includes(parada.estado);
const esImagen = (valor) => typeof valor === 'string' && valor.length <= MAX_IMAGEN && /^data:image\/(jpeg|png);base64,[A-Za-z0-9+/]+=*$/.test(valor);
const contar = (paradas, estado) => paradas.filter((p) => p.estado === estado).length;

/** Trabajo del repartidor. Todo parte de su propia cuenta: ninguna operación recibe otro repartidor. */
export class Reparto extends ServicioBase {
  #jornada(usuario) {
    return this.almacen.filtrar('jornadas', 'repartidorId', usuario.id).find((j) => !j.fin);
  }

  #exigirJornada(usuario) {
    const jornada = this.#jornada(usuario);
    if (!jornada) throw new ErrorDominio('Ponte en línea primero.', 409);
    return jornada;
  }

  #rutas(usuario) {
    return this.almacen.filtrar('rutas', 'repartidorId', usuario.id);
  }

  #rutaVigente(usuario) {
    const rutas = this.#rutas(usuario);
    const hoy = diaDe(this.ahora());
    return rutas.find((r) => r.estado === 'en_curso') ?? rutas.find((r) => r.estado === 'planificada' && r.fecha === hoy);
  }

  miJornada(_datos, usuario) {
    const hoy = diaDe(this.ahora());
    const ruta = this.#rutaVigente(usuario);
    const delDia = this.#rutas(usuario).filter((r) => r.fecha === hoy || r.id === ruta?.id).flatMap((r) => r.paradas);
    const paradas = ruta ? this.#detallar(ruta, usuario) : [];
    const { empresa, lat, lng } = this.configuracion();
    return {
      activa: Boolean(this.#jornada(usuario)),
      desde: this.#jornada(usuario)?.inicio ?? null,
      resumen: {
        total: delDia.length,
        entregadas: contar(delDia, 'entregada'),
        fallidas: contar(delDia, 'fallida'),
        pendientes: delDia.filter(abierta).length,
        minutosRestantes: paradas.filter(abierta).at(-1)?.minutos ?? 0,
      },
      ruta: ruta ? { id: ruta.id, estado: ruta.estado, vehiculo: ruta.vehiculo, distanciaKm: ruta.distanciaKm, paradas } : null,
      deposito: { empresa, lat, lng },
      alertas: this.#alertas(usuario),
    };
  }

  #alertas(usuario) {
    return this.almacen.filtrar('alertas', 'repartidorId', usuario.id).filter((a) => !a.leida).reverse();
  }

  #detallar(ruta, usuario) {
    const desde = this.almacen.obtener('posiciones', usuario.id) ?? this.configuracion();
    const detalles = ruta.paradas.map((parada) => {
      const { numero, items, notas, prioridad, clienteId } = this.almacen.obtener('pedidos', parada.pedidoId);
      const { nombre, telefono, direccion, barrio, ciudad, referencia, lat, lng } = this.almacen.obtener('clientes', clienteId);
      return {
        ...parada,
        numero,
        notas,
        prioridad,
        cliente: { nombre, telefono, direccion, barrio, ciudad, referencia, lat, lng },
        items: items.map(({ codigo, nombre: producto, cantidad, observacion }) => ({ codigo, nombre: producto, cantidad, observacion })),
      };
    });
    const pendientes = detalles.filter(abierta);
    const minutos = estimarLlegadas(desde, pendientes.map((p) => p.cliente), this.ahora());
    return detalles.map((d) => ({ ...d, minutos: abierta(d) ? minutos[pendientes.indexOf(d)] : null }));
  }

  iniciarJornada(_datos, usuario) {
    if (!this.#jornada(usuario)) {
      this.almacen.guardar('jornadas', { repartidorId: usuario.id, inicio: this.ahora().toISOString(), fin: '' });
      this.emitir({ repartidores: [usuario.id] });
    }
    return this.miJornada({}, usuario);
  }

  finalizarJornada(_datos, usuario) {
    const jornada = this.#exigirJornada(usuario);
    if (this.#rutas(usuario).some((r) => r.estado === 'en_curso')) {
      throw new ErrorDominio('Todavía tienes paradas abiertas. Entrégalas o registra la novedad.', 409);
    }
    this.almacen.transaccion(() => {
      this.almacen.guardar('jornadas', { ...jornada, fin: this.ahora().toISOString() });
      this.almacen.eliminar('posiciones', usuario.id);
    });
    this.emitir({ repartidores: [usuario.id] });
    return this.miJornada({}, usuario);
  }

  iniciarRuta(_datos, usuario) {
    this.#exigirJornada(usuario);
    const ruta = this.#rutaVigente(usuario);
    if (ruta?.estado !== 'planificada') throw new ErrorDominio('No tienes una ruta por iniciar.', 409);
    const pedidos = ruta.paradas.map((p) => this.almacen.obtener('pedidos', p.pedidoId));
    const faltan = pedidos.filter((p) => p.estado !== 'listo').map((p) => p.numero);
    if (faltan.length) throw new ErrorDominio(`Faltan pedidos por alistar: ${faltan.join(', ')}.`, 409);
    this.almacen.transaccion(() => {
      this.almacen.guardar('rutas', { ...ruta, estado: 'en_curso', inicio: this.ahora().toISOString() });
      for (const pedido of pedidos) {
        this.registrarEstado(pedido, 'en_ruta', usuario);
        this.notificar(pedido, 'despacho');
      }
    });
    this.emitir({ pedidos: pedidos.map((p) => p.id), repartidores: [usuario.id] });
    return this.miJornada({}, usuario);
  }

  registrarPosicion({ precision, ...datos }, usuario) {
    this.#exigirJornada(usuario);
    const punto = reglas.ubicacion(datos, true);
    this.almacen.guardar('posiciones', {
      id: usuario.id,
      ...punto,
      precision: Number.isFinite(Number(precision)) ? Math.round(Number(precision)) : 0,
      fecha: this.ahora().toISOString(),
    });
    const ruta = this.#rutas(usuario).find((r) => r.estado === 'en_curso');
    if (ruta) this.#avisarCercania(ruta, punto);
    this.emitir({ pedidos: ruta?.paradas.filter(abierta).map((p) => p.pedidoId), repartidores: [usuario.id] });
    // Con la pantalla bloqueada, la respuesta es la vía por la que el teléfono se entera de un cambio.
    return { ok: true, alertas: this.#alertas(usuario) };
  }

  #avisarCercania(ruta, punto) {
    const parada = ruta.paradas.find((p) => p.estado === 'en_camino');
    if (!parada) return;
    const pedido = this.almacen.obtener('pedidos', parada.pedidoId);
    const cliente = this.almacen.obtener('clientes', pedido.clienteId);
    if (cliente.lat === null || distancia(punto, cliente) > CERCA_KM) return;
    // Un aviso por salida: si el pedido se reprograma, vuelve a avisar en la ruta nueva.
    const yaAvisado = this.almacen.filtrar('notificaciones', 'pedidoId', pedido.id).some((n) => n.tipo === 'cerca' && n.fecha >= ruta.inicio);
    if (!yaAvisado) this.notificar(pedido, 'cerca');
  }

  /* ---------- Paradas ---------- */

  /** Repetir el mismo cambio no lo duplica: la cola sin conexión puede reenviarlo. */
  actualizarParada(datos, usuario) {
    const pedido = this.exigir('pedidos', datos.id);
    const ruta = pedido.rutaId ? this.almacen.obtener('rutas', pedido.rutaId) : null;
    const parada = ruta?.repartidorId === usuario.id && ruta.paradas.find((p) => p.pedidoId === pedido.id);
    if (!parada) throw new ErrorDominio('Esa parada no está en tu ruta.', 404);
    const estado = reglas.unoDe(datos.estado, ['en_camino', 'entregada', 'fallida'], 'El estado');
    if (parada.estado === estado) return { ok: true };
    if (ruta.estado !== 'en_curso' || !abierta(parada)) throw new ErrorDominio(`${pedido.numero} ya no admite cambios.`, 409);

    const cierre = estado === 'en_camino' ? null : this.#validarCierre(estado, datos, pedido);
    const fecha = this.#momento(datos.fecha);
    this.almacen.transaccion(() => {
      const paradas = ruta.paradas.map((p) => this.#mover(p, pedido.id, estado, fecha, cierre));
      const terminada = !paradas.some(abierta);
      this.almacen.guardar('rutas', { ...ruta, paradas, ...(terminada && { estado: 'finalizada', fin: fecha }) });
      if (cierre) this.#cerrar(pedido, estado, usuario, fecha, cierre);
    });
    this.emitir({ pedidos: ruta.paradas.map((p) => p.pedidoId), repartidores: [usuario.id] });
    return { ok: true };
  }

  #mover(parada, pedidoId, estado, fecha, cierre) {
    if (parada.pedidoId === pedidoId) return { ...parada, estado, fecha, motivo: cierre?.motivo ?? '' };
    // Solo se va hacia una parada a la vez.
    return estado === 'en_camino' && parada.estado === 'en_camino' ? { ...parada, estado: 'pendiente' } : parada;
  }

  #cerrar(pedido, estado, usuario, fecha, { motivo, prueba }) {
    if (prueba) this.almacen.guardar('pruebas', { pedidoId: pedido.id, repartidor: usuario.nombre, fecha, ...prueba });
    this.registrarEstado(pedido, estado === 'entregada' ? 'entregado' : 'fallido', usuario, motivo, fecha);
  }

  /** Hora en que ocurrió, si se registró sin conexión en el último día. */
  #momento(valor) {
    const ahora = this.ahora().getTime();
    const momento = new Date(valor ?? NaN).getTime();
    return new Date(momento <= ahora && momento > ahora - DIA ? momento : ahora).toISOString();
  }

  #validarCierre(estado, datos, pedido) {
    if (estado === 'fallida') return this.#validarNovedad(datos);
    const { tipo, valor, recibe } = datos.prueba ?? {};
    reglas.unoDe(tipo, ['foto', 'firma', 'pin'], 'La prueba de entrega');
    if (tipo === 'pin') this.#comprobarPin(pedido, valor);
    else if (!esImagen(valor)) throw new ErrorDominio('La imagen de la prueba no es válida.');
    return { motivo: '', prueba: { tipo, imagen: tipo === 'pin' ? '' : valor, recibe: reglas.textoOpcional(recibe, 'Quién recibe', 80) } };
  }

  /** Si nadie recibe, la foto del lugar es obligatoria; en las demás novedades es opcional. */
  #validarNovedad({ motivo, nota, foto }) {
    const nombre = reglas.MOTIVOS[reglas.unoDe(motivo, Object.keys(reglas.MOTIVOS), 'El motivo')];
    if (motivo === 'ausente' && !foto) throw new ErrorDominio('Toma una foto que muestre que nadie recibió el pedido.');
    if (foto && !esImagen(foto)) throw new ErrorDominio('La foto de la novedad no es válida.');
    const detalle = reglas.textoOpcional(nota, 'La nota', 200);
    return {
      motivo: detalle ? `${nombre}: ${detalle}` : nombre,
      prueba: foto ? { tipo: 'novedad', imagen: foto, recibe: '' } : null,
    };
  }

  #comprobarPin(pedido, valor) {
    const seguimiento = this.almacen.buscar('seguimientos', 'pedidoId', pedido.id);
    if (seguimiento.intentos >= MAX_INTENTOS_PIN) throw new ErrorDominio('Código bloqueado por intentos. Usa foto o firma.', 409);
    if (String(valor) !== seguimiento.pin) {
      this.almacen.guardar('seguimientos', { ...seguimiento, intentos: seguimiento.intentos + 1 });
      throw new ErrorDominio(`El código de ${pedido.numero} no coincide.`);
    }
  }

  leerAlertas(_datos, usuario) {
    for (const alerta of this.almacen.filtrar('alertas', 'repartidorId', usuario.id)) {
      if (!alerta.leida) this.almacen.guardar('alertas', { ...alerta, leida: true });
    }
    return { ok: true };
  }

  miHistorial(_datos, usuario) {
    return this.#rutas(usuario)
      .filter((r) => r.estado === 'finalizada')
      .slice(-30)
      .reverse()
      .map(({ id, fecha, inicio, fin, distanciaKm, paradas }) => ({
        id, fecha, inicio, fin, distanciaKm, total: paradas.length,
        entregadas: contar(paradas, 'entregada'), fallidas: contar(paradas, 'fallida'),
      }));
  }
}
