import { normalizarDireccion } from './direcciones.js';
import { ErrorDominio } from './errores.js';
import { diaDe, validarDia } from './fechas.js';
import { matrizEstimada, optimizarConPrioridad, recorrer, repartir } from './geo.js';
import * as reglas from './reglas.js';
import { ServicioBase } from './servicio-base.js';

const POR_ALISTAR = ['pendiente', 'en_preparacion', 'listo'];
const MAX_PARADAS = 50;
const abierta = (parada) => ['pendiente', 'en_camino'].includes(parada.estado);

/** Operación diaria de la empresa: carga, rutas, monitoreo y avisos. */
export class Despacho extends ServicioBase {
  #dia(fecha) {
    return fecha ? validarDia(fecha, 'El día') : diaDe(this.ahora());
  }

  #conCliente(pedido) {
    const { nombre, direccion, barrio, ciudad, referencia, lat, lng } = this.almacen.obtener('clientes', pedido.clienteId);
    return { ...pedido, cliente: { nombre, direccion, barrio, ciudad, referencia, lat, lng } };
  }

  pedidosDelDia({ fecha, estado = '' } = {}) {
    const dia = this.#dia(fecha);
    const pedidos = this.almacen.filtrar('pedidos', 'fechaEntrega', dia);
    const porEstado = Object.fromEntries(Object.keys(reglas.NOMBRE_ESTADO).map((e) => [e, pedidos.filter((p) => p.estado === e).length]));
    const atrasados = this.almacen.listar('pedidos').filter((p) => p.fechaEntrega < diaDe(this.ahora()) && [...POR_ALISTAR, 'fallido'].includes(p.estado));
    return {
      fecha: dia,
      porEstado,
      atrasados: atrasados.map(({ id, numero, fechaEntrega, estado: actual }) => ({ id, numero, fechaEntrega, estado: actual })),
      pedidos: pedidos
        .filter((p) => !estado || p.estado === estado)
        .sort((a, b) => b.prioridad - a.prioridad || a.id - b.id)
        .map((p) => this.#conCliente(p)),
    };
  }

  /** Suma los productos de cada ruta para alistar y cargar una sola vez. */
  cargaDelDia({ fecha } = {}) {
    const dia = this.#dia(fecha);
    const sinRuta = this.almacen.filtrar('pedidos', 'fechaEntrega', dia).filter((p) => !p.rutaId && POR_ALISTAR.includes(p.estado));
    const grupos = this.listarRutas({ fecha: dia }).map((ruta) => ({
      rutaId: ruta.id,
      titulo: `Ruta ${ruta.id}: ${ruta.repartidor}`,
      vehiculo: ruta.vehiculo,
      pedidos: ruta.paradas.map((p) => this.almacen.obtener('pedidos', p.pedidoId)),
    }));
    if (sinRuta.length) grupos.push({ rutaId: null, titulo: 'Sin ruta asignada', vehiculo: '', pedidos: sinRuta });
    return grupos.map(({ pedidos, ...grupo }) => ({ ...grupo, pedidos: pedidos.length, productos: this.#consolidar(pedidos) }));
  }

  #consolidar(pedidos) {
    const productos = new Map();
    for (const { numero, items } of pedidos) {
      for (const { productoId, codigo, nombre, cantidad, observacion } of items) {
        const fila = productos.get(productoId) ?? { productoId, codigo, nombre, cantidad: 0, pedidos: 0, observaciones: [] };
        fila.cantidad += cantidad;
        fila.pedidos += 1;
        if (observacion) fila.observaciones.push(`${numero}: ${observacion}`);
        productos.set(productoId, fila);
      }
    }
    return [...productos.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  /* ---------- Rutas ---------- */

  listarRutas({ fecha } = {}) {
    return this.almacen.filtrar('rutas', 'fecha', this.#dia(fecha)).map((ruta) => this.#presentar(ruta));
  }

  #presentar(ruta) {
    return {
      ...ruta,
      repartidor: this.almacen.obtener('usuarios', ruta.repartidorId).nombre,
      paradas: ruta.paradas.map((parada) => {
        const { numero, estado, prioridad, cliente } = this.#conCliente(this.almacen.obtener('pedidos', parada.pedidoId));
        return { ...parada, numero, estadoPedido: estado, prioridad, cliente };
      }),
    };
  }

  /** Asigna todos los pedidos ubicados del día entre los repartidores elegidos. */
  async planificarRutas({ fecha, asignaciones }) {
    const dia = this.#dia(fecha);
    if (!Array.isArray(asignaciones) || !asignaciones.length) throw new ErrorDominio('Elige al menos un repartidor.');
    const libres = this.almacen
      .filtrar('pedidos', 'fechaEntrega', dia)
      .filter((p) => !p.rutaId && POR_ALISTAR.includes(p.estado))
      .map((p) => this.#conCliente(p));
    const ubicados = libres.filter((p) => p.cliente.lat !== null);
    if (!ubicados.length) throw new ErrorDominio('No hay pedidos con ubicación para planificar en ese día.', 409);
    if (ubicados.length > asignaciones.length * MAX_PARADAS) {
      throw new ErrorDominio(`Cada ruta admite ${MAX_PARADAS} paradas. Agrega más repartidores.`);
    }
    const puntos = ubicados.map(({ id, cliente }) => ({ id, lat: cliente.lat, lng: cliente.lng }));
    const grupos = repartir(puntos, this.configuracion(), Math.min(asignaciones.length, puntos.length));
    const rutas = [];
    for (const [i, grupo] of grupos.entries()) {
      rutas.push(await this.#guardarRuta(null, { ...asignaciones[i], fecha: dia, pedidoIds: grupo.map((p) => p.id) }, true));
    }
    return { rutas, sinUbicacion: libres.filter((p) => p.cliente.lat === null).map((p) => p.numero) };
  }

  crearRuta(datos) {
    return this.#guardarRuta(null, datos, datos.optimizar === true);
  }

  editarRuta(datos) {
    return this.#guardarRuta(this.exigir('rutas', datos.id), datos, false);
  }

  optimizarRuta({ id }) {
    const ruta = this.exigir('rutas', id);
    return this.#guardarRuta(ruta, { ...ruta, pedidoIds: ruta.paradas.filter(abierta).map((p) => p.pedidoId) }, true);
  }

  async #guardarRuta(previa, datos, optimizar) {
    const pedidos = this.#validarPedidos(previa, datos.pedidoIds);
    const trazado = await this.#trazar(previa, pedidos, optimizar);
    const { ruta, afectados } = this.almacen.transaccion(() => {
      // El cálculo pudo tardar: se valida otra vez con los datos de este momento.
      const actual = previa && this.exigir('rutas', previa.id);
      this.#validarPedidos(actual, datos.pedidoIds);
      return this.#aplicarRuta(actual, datos, trazado);
    });
    this.emitir({ pedidos: afectados, repartidores: [...new Set([ruta.repartidorId, previa?.repartidorId ?? ruta.repartidorId])] });
    return this.#presentar(ruta);
  }

  #validarPedidos(ruta, pedidoIds) {
    if (ruta?.estado === 'finalizada') throw new ErrorDominio('Una ruta finalizada no se puede cambiar.', 409);
    if (!Array.isArray(pedidoIds) || !pedidoIds.length) throw new ErrorDominio('La ruta necesita al menos una parada.');
    if (pedidoIds.length > MAX_PARADAS) throw new ErrorDominio(`Una ruta admite máximo ${MAX_PARADAS} paradas.`);
    if (new Set(pedidoIds).size !== pedidoIds.length) throw new ErrorDominio('Hay un pedido repetido en la ruta.');
    return pedidoIds.map((id) => this.#validarPedido(ruta, this.#conCliente(this.exigir('pedidos', id))));
  }

  #validarPedido(ruta, pedido) {
    const propia = ruta?.paradas.find((p) => p.pedidoId === pedido.id);
    if (propia && abierta(propia)) return pedido;
    if (propia || pedido.rutaId) throw new ErrorDominio(`${pedido.numero} ya está en una ruta.`, 409);
    const admitidos = ruta?.estado === 'en_curso' ? ['listo'] : POR_ALISTAR;
    if (!admitidos.includes(pedido.estado)) {
      throw new ErrorDominio(`${pedido.numero} está en «${reglas.NOMBRE_ESTADO[pedido.estado]}» y no se puede agregar.`, 409);
    }
    if (pedido.cliente.lat === null) throw new ErrorDominio(`Ubica en el mapa a ${pedido.cliente.nombre} para agregar ${pedido.numero}.`, 409);
    return pedido;
  }

  async #trazar(ruta, pedidos, optimizar) {
    const enCurso = ruta?.estado === 'en_curso' && this.almacen.obtener('posiciones', ruta.repartidorId);
    const origen = enCurso || this.configuracion();
    const puntos = [origen, ...pedidos.map((p) => p.cliente)].map(({ lat, lng }) => ({ lat, lng }));
    const matriz = (await this.matriz?.(puntos)) ?? matrizEstimada(puntos, this.ahora());
    const orden = optimizar ? optimizarConPrioridad(pedidos, matriz.min) : pedidos.map((_, i) => i + 1);
    const paradas = recorrer(orden, matriz).map(({ nodo, km, llegadaMin }) => ({ pedidoId: pedidos[nodo - 1].id, km, llegadaMin }));
    return { paradas, fuente: matriz.fuente };
  }

  #aplicarRuta(previa, datos, { paradas, fuente }) {
    const repartidor = this.exigirActivo('usuarios', datos.repartidorId);
    if (repartidor.rol !== 'repartidor') throw new ErrorDominio('La ruta debe asignarse a un repartidor.');
    if (previa?.estado === 'en_curso' && previa.repartidorId !== repartidor.id) {
      throw new ErrorDominio('La ruta ya está en curso. Mueve sus paradas a la ruta de otro repartidor.', 409);
    }
    const antes = previa?.paradas ?? [];
    const base = previa ?? { fecha: this.#dia(datos.fecha), estado: 'planificada', inicio: '', fin: '' };
    const ruta = this.almacen.guardar('rutas', {
      ...base,
      repartidorId: repartidor.id,
      vehiculo: reglas.textoOpcional(datos.vehiculo, 'El vehículo', 40),
      fuente,
      distanciaKm: paradas.at(-1).km,
      duracionMin: paradas.at(-1).llegadaMin,
      paradas: [
        ...antes.filter((p) => !abierta(p)),
        ...paradas.map((p) => ({ estado: 'pendiente', fecha: '', motivo: '', ...antes.find((a) => a.pedidoId === p.pedidoId), ...p })),
      ],
    });
    const nuevos = paradas.map((p) => p.pedidoId).filter((id) => !antes.some((a) => a.pedidoId === id));
    const retirados = antes.filter((a) => abierta(a) && !paradas.some((p) => p.pedidoId === a.pedidoId)).map((a) => a.pedidoId);
    for (const id of nuevos) this.#entrar(ruta, id);
    for (const id of retirados) this.#salir(id);
    this.#alertarCambios(previa, ruta, nuevos, retirados);
    return { ruta, afectados: [...antes, ...ruta.paradas].map((p) => p.pedidoId) };
  }

  #entrar(ruta, pedidoId) {
    const pedido = { ...this.almacen.obtener('pedidos', pedidoId), rutaId: ruta.id };
    if (ruta.estado !== 'en_curso') return this.almacen.guardar('pedidos', pedido);
    this.registrarEstado(pedido, 'en_ruta', { nombre: 'Despacho' }, `Agregado a la ruta ${ruta.id}`);
    return this.notificar(pedido, 'despacho');
  }

  #salir(pedidoId) {
    const pedido = { ...this.almacen.obtener('pedidos', pedidoId), rutaId: null };
    if (pedido.estado === 'en_ruta') this.registrarEstado(pedido, 'listo', { nombre: 'Despacho' }, 'Retirado de la ruta');
    else this.almacen.guardar('pedidos', pedido);
  }

  #alertarCambios(previa, ruta, nuevos, retirados) {
    const numeros = (ids) => ids.map((id) => {
      const { numero, prioridad } = this.almacen.obtener('pedidos', id);
      return prioridad ? `${numero} (prioritario)` : numero;
    }).join(', ');
    if (previa?.repartidorId !== ruta.repartidorId) {
      if (previa) this.alertar(previa.repartidorId, `La ruta ${ruta.id} pasó a otro repartidor.`);
      return this.alertar(ruta.repartidorId, `Tienes una ruta con ${ruta.paradas.length} ${ruta.paradas.length === 1 ? 'parada' : 'paradas'}.`);
    }
    if (nuevos.length) this.alertar(ruta.repartidorId, `Nueva parada en tu ruta: ${numeros(nuevos)}.`);
    if (retirados.length) this.alertar(ruta.repartidorId, `Se retiró de tu ruta: ${numeros(retirados)}.`);
    const orden = ({ paradas }) => paradas.filter(abierta).map((p) => p.pedidoId).join();
    if (!nuevos.length && !retirados.length && orden(previa) !== orden(ruta)) this.alertar(ruta.repartidorId, 'Cambió el orden de tus paradas.');
    return undefined;
  }

  eliminarRuta({ id }) {
    const ruta = this.exigir('rutas', id);
    if (ruta.estado !== 'planificada') throw new ErrorDominio('Solo se eliminan rutas que no han salido.', 409);
    this.almacen.transaccion(() => {
      for (const { pedidoId } of ruta.paradas) this.#salir(pedidoId);
      this.almacen.eliminar('rutas', ruta.id);
      this.alertar(ruta.repartidorId, `Se eliminó la ruta ${ruta.id}.`);
    });
    this.emitir({ pedidos: ruta.paradas.map((p) => p.pedidoId), repartidores: [ruta.repartidorId] });
    return { ok: true };
  }

  /* ---------- Monitoreo y avisos ---------- */

  monitoreo() {
    const { empresa, lat, lng } = this.configuracion();
    const repartidores = this.almacen.filtrar('jornadas', 'fin', '').map(({ repartidorId, inicio }) => {
      const ruta = this.almacen.filtrar('rutas', 'repartidorId', repartidorId).find((r) => r.estado === 'en_curso');
      return {
        id: repartidorId,
        nombre: this.almacen.obtener('usuarios', repartidorId).nombre,
        desde: inicio,
        posicion: this.almacen.obtener('posiciones', repartidorId) ?? null,
        ruta: ruta ? this.#presentar(ruta) : null,
      };
    });
    return { deposito: { empresa, lat, lng }, repartidores };
  }

  listarNotificaciones() {
    return this.almacen
      .listar('notificaciones')
      .slice(-50)
      .reverse()
      .map((n) => ({
        ...n,
        numero: this.almacen.obtener('pedidos', n.pedidoId).numero,
        seguimiento: this.almacen.buscar('seguimientos', 'pedidoId', n.pedidoId)?.id,
      }));
  }

  marcarNotificacion({ id, estado }) {
    const notificacion = this.almacen.guardar('notificaciones', {
      ...this.exigir('notificaciones', id),
      estado: reglas.unoDe(estado, ['enviada', 'error'], 'El estado'),
    });
    this.emitir({});
    return notificacion;
  }

  async geocodificar({ direccion, barrio, ciudad }) {
    if (!this.buscarDireccion) throw new ErrorDominio('Sin servidor no se pueden buscar direcciones. Marca el punto en el mapa.', 503);
    const normalizada = normalizarDireccion(reglas.texto(direccion, 'la dirección', { max: 160 }));
    const lugar = { direccion: normalizada, barrio: reglas.textoOpcional(barrio, 'El barrio', 60), ciudad: reglas.textoOpcional(ciudad, 'La ciudad', 60) };
    return { direccion: normalizada, resultados: await this.buscarDireccion(lugar) };
  }

  obtenerConfiguracion() {
    const repartidores = this.almacen.listar('usuarios').filter((u) => u.rol === 'repartidor' && u.activo);
    return { ...this.configuracion(), repartidores: repartidores.map(({ id, nombre }) => ({ id, nombre })) };
  }

  guardarConfiguracion(datos) {
    return this.almacen.guardar('configuracion', {
      id: 1,
      empresa: reglas.texto(datos.empresa, 'el nombre de la empresa', { max: 80 }),
      direccion: normalizarDireccion(reglas.textoOpcional(datos.direccion, 'La dirección', 160)),
      ...reglas.ubicacion(datos, true),
    });
  }
}
