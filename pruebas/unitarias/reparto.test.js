import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlmacenMemoria } from '../../nucleo/almacen-memoria.js';
import { OPERACIONES } from '../../nucleo/operaciones.js';
import { CUENTAS_DEMO, sembrarDemo } from '../../nucleo/semilla.js';
import { ServicioPedidos } from '../../nucleo/servicio.js';
import { AlmacenSqlite } from '../../servidor/almacen-sqlite.js';

vi.mock('../../nucleo/seguridad.js', async (original) => {
  const real = await original();
  return { ...real, cifrarClave: (clave) => real.cifrarClave(clave, 1000) };
});

const FOTO = 'data:image/jpeg;base64,/9j/4AAQ';
const LISTOS = [3, 5, 7, 8, 9]; // pedidos de ejemplo listos para hoy; el 9 es prioritario
const HOY = '2026-03-10';

describe.each([
  ['memoria', () => new AlmacenMemoria()],
  ['sqlite', () => new AlmacenSqlite()],
])('Despacho y reparto con almacén %s', (_nombre, crear) => {
  let almacen, servicio, hora, admin, vendedor, camilo, diana, eventos;
  const como = async (cuenta) => {
    const { token, usuario } = await servicio.ejecutar('iniciarSesion', cuenta);
    return Object.assign((nombre, datos) => servicio.ejecutar(nombre, datos, token), { id: usuario.id, token });
  };
  const rutaPara = (repartidor, pedidoIds = LISTOS, extra = {}) => admin('crearRuta', { repartidorId: repartidor.id, vehiculo: 'ABC123', pedidoIds, ...extra });
  const salir = async (repartidor, pedidoIds) => {
    const ruta = await rutaPara(repartidor, pedidoIds);
    await repartidor('iniciarJornada');
    await repartidor('iniciarRuta');
    return ruta;
  };
  const enlace = async (id) => (await admin('obtenerPedido', { id })).seguimiento;
  const seguir = (token) => servicio.ejecutar('verSeguimiento', { token });

  beforeEach(async () => {
    hora = new Date('2026-03-10T15:00:00Z');
    almacen = crear();
    await sembrarDemo(almacen, hora);
    servicio = new ServicioPedidos(almacen, { ahora: () => hora });
    [admin, vendedor, camilo, diana] = await Promise.all(CUENTAS_DEMO.map(como));
    eventos = [];
    servicio.escuchar((e) => eventos.push(e));
  });
  afterEach(() => almacen.cerrar?.());

  describe('empresa', () => {
    it('RF-01: muestra y filtra los pedidos del día, con los prioritarios primero', async () => {
      const dia = await vendedor('pedidosDelDia');
      expect(dia.fecha).toBe(HOY);
      expect(dia.pedidos).toHaveLength(8);
      expect(dia.pedidos[0]).toMatchObject({ numero: 'PED-00009', prioridad: true });
      expect(dia.porEstado).toMatchObject({ listo: 5, en_preparacion: 2, pendiente: 1 });
      expect((await vendedor('pedidosDelDia', { estado: 'listo' })).pedidos).toHaveLength(5);
      expect((await vendedor('pedidosDelDia', { fecha: '2026-03-11' })).pedidos).toHaveLength(0);
    });
    it('avisa de los pedidos atrasados', async () => {
      hora = new Date('2026-03-10T22:00:00Z');
      almacen.guardar('pedidos', { ...almacen.obtener('pedidos', 6), fechaEntrega: '2026-03-08' });
      expect((await admin('pedidosDelDia')).atrasados).toMatchObject([{ numero: 'PED-00006' }]);
    });
    it('RF-02: cada producto lleva código, cantidad y observación', async () => {
      const { items } = await vendedor('crearPedido', { clienteId: 1, items: [{ productoId: 1, cantidad: 2, observacion: 'Molido' }] });
      expect(items[0]).toMatchObject({ codigo: 'CAF-500', nombre: 'Café del Huila 500 g', cantidad: 2, observacion: 'Molido' });
    });
    it('RF-03: consolida la carga por ruta y lo que falta asignar', async () => {
      const ruta = await rutaPara(camilo, [3, 8]);
      const [enRuta, sinRuta] = await admin('cargaDelDia');
      expect(enRuta).toMatchObject({ rutaId: ruta.id, vehiculo: 'ABC123', pedidos: 2 });
      // 12 cafés del pedido 3 y 2 del pedido 8
      expect(enRuta.productos.find((p) => p.codigo === 'CAF-500')).toMatchObject({ cantidad: 14, pedidos: 2 });
      expect(sinRuta).toMatchObject({ rutaId: null, pedidos: 6 });
    });
    it('RF-04: planifica todos los pedidos entre los repartidores', async () => {
      const { rutas, sinUbicacion } = await admin('planificarRutas', { asignaciones: [{ repartidorId: camilo.id }, { repartidorId: diana.id }] });
      expect(rutas).toHaveLength(2);
      expect(rutas.flatMap((r) => r.paradas)).toHaveLength(8);
      expect(sinUbicacion).toEqual([]);
      const urgente = rutas.find((r) => r.paradas.some((p) => p.prioridad));
      expect(urgente.paradas[0].prioridad).toBe(true);
      await expect(admin('planificarRutas', { asignaciones: [{ repartidorId: camilo.id }] })).rejects.toMatchObject({ estado: 409 });
    });
    it('RF-04: usa las distancias por calles cuando el servidor las entrega', async () => {
      const matriz = async (puntos) => ({ km: puntos.map(() => puntos.map(() => 1)), min: puntos.map(() => puntos.map(() => 3)), fuente: 'calles' });
      const otro = new ServicioPedidos(almacen, { ahora: () => hora, matriz });
      const ruta = await otro.ejecutar('crearRuta', { repartidorId: camilo.id, pedidoIds: [3, 5] }, admin.token);
      expect(ruta).toMatchObject({ fuente: 'calles', distanciaKm: 2, duracionMin: 11 });
    });
    it('no planifica clientes sin ubicación y los informa', async () => {
      const cliente = await admin('crearCliente', { nombre: 'Sin mapa', documento: '1' });
      const { numero, id } = await admin('crearPedido', { clienteId: cliente.id, items: [{ productoId: 1, cantidad: 1 }] });
      expect((await admin('planificarRutas', { asignaciones: [{ repartidorId: camilo.id }] })).sinUbicacion).toEqual([numero]);
      await expect(rutaPara(diana, [id])).rejects.toThrow('Ubica en el mapa');
    });
    it('RF-05: reordena y reasigna, y alerta a los repartidores', async () => {
      const ruta = await rutaPara(camilo, [3, 5, 7]);
      await camilo('leerAlertas');
      const cambiada = await admin('editarRuta', { id: ruta.id, repartidorId: camilo.id, pedidoIds: [7, 3, 5] });
      expect(cambiada.paradas.map((p) => p.pedidoId)).toEqual([7, 3, 5]);
      expect((await camilo('miJornada')).alertas).toMatchObject([{ mensaje: 'Cambió el orden de tus paradas.' }]);
      await camilo('iniciarJornada');
      expect((await camilo('registrarPosicion', { lat: 4.6, lng: -74.1 })).alertas).toMatchObject([{ mensaje: 'Cambió el orden de tus paradas.' }]);
      await admin('editarRuta', { id: ruta.id, repartidorId: diana.id, pedidoIds: [7, 3, 5] });
      expect((await camilo('miJornada')).ruta).toBeNull();
      expect((await diana('miJornada')).ruta.paradas).toHaveLength(3);
    });
    it('un pedido no puede estar en dos rutas, ni una ruta con un vendedor', async () => {
      await rutaPara(camilo, [3]);
      await expect(rutaPara(diana, [3, 5])).rejects.toThrow('ya está en una ruta');
      await expect(rutaPara(vendedor, [5])).rejects.toThrow('a un repartidor');
      await expect(rutaPara(diana, [1])).rejects.toMatchObject({ estado: 409 });
      await expect(rutaPara(diana, [])).rejects.toThrow('al menos una parada');
      await expect(rutaPara(diana, [5, 5])).rejects.toThrow('repetido');
      expect((await admin('obtenerPedido', { id: 5 })).rutaId).toBeNull();
    });
    it('eliminar, cancelar o reprogramar libera la ruta', async () => {
      const ruta = await rutaPara(camilo, [3, 5, 7]);
      await admin('cambiarEstado', { id: 3, estado: 'cancelado' });
      await admin('reprogramarPedido', { id: 5, fechaEntrega: '2026-03-12' });
      expect((await admin('listarRutas'))[0].paradas.map((p) => p.pedidoId)).toEqual([7]);
      await admin('eliminarRuta', { id: ruta.id });
      expect(await admin('listarRutas')).toEqual([]);
      expect(await admin('obtenerPedido', { id: 7 })).toMatchObject({ rutaId: null, estado: 'listo' });
    });
    it('optimizar mejora un orden manual malo', async () => {
      const ruta = await rutaPara(camilo, [9, 5, 3, 7, 8]);
      const mejor = await admin('optimizarRuta', { id: ruta.id });
      expect(mejor.paradas[0].pedidoId).toBe(9);
      expect(mejor.duracionMin).toBeLessThanOrEqual(ruta.duracionMin);
    });
    it('geocodifica con la dirección normalizada, o explica que falta el servidor', async () => {
      await expect(admin('geocodificar', { direccion: 'cra 1 # 2-3' })).rejects.toMatchObject({ estado: 503 });
      const buscarDireccion = vi.fn(async () => [{ lat: 1, lng: 2, nombre: 'x' }]);
      const otro = new ServicioPedidos(almacen, { ahora: () => hora, buscarDireccion });
      const r = await otro.ejecutar('geocodificar', { direccion: 'kra 7 no 32 - 16', barrio: 'La Merced', ciudad: 'Bogotá' }, admin.token);
      expect(r).toMatchObject({ direccion: 'Carrera 7 # 32-16', resultados: [{ lat: 1 }] });
      expect(buscarDireccion).toHaveBeenCalledWith({ direccion: 'Carrera 7 # 32-16', barrio: 'La Merced', ciudad: 'Bogotá' });
    });
    it('guarda la bodega', async () => {
      await admin('guardarConfiguracion', { empresa: 'Mi empresa', direccion: 'cl 1 # 2-3', lat: '4.6', lng: '-74.1' });
      expect(await vendedor('obtenerConfiguracion')).toMatchObject({ empresa: 'Mi empresa', lat: 4.6, repartidores: [{ nombre: 'Camilo Reparto' }, { nombre: 'Diana Rutas' }] });
      await expect(admin('guardarConfiguracion', { empresa: 'x', lat: '', lng: '' })).rejects.toThrow('ubicación');
      await expect(vendedor('guardarConfiguracion', {})).rejects.toMatchObject({ estado: 403 });
    });
  });

  describe('repartidor', () => {
    it('RF-07 y RF-08: su tablero resume la jornada y detalla las paradas', async () => {
      await salir(camilo);
      const { resumen, ruta } = await camilo('miJornada');
      expect(resumen).toMatchObject({ total: 5, entregadas: 0, fallidas: 0, pendientes: 5 });
      expect(resumen.minutosRestantes).toBeGreaterThan(0);
      expect((await camilo('miJornada')).deposito).toMatchObject({ empresa: 'Distribuidora La Sabana', lat: 4.6352 });
      expect(ruta.paradas[0]).toMatchObject({ numero: 'PED-00003', cliente: { telefono: '300 555 0103', referencia: 'Segundo piso' }, items: [{ codigo: 'CAF-500' }, {}] });
    });
    it('no sale con pedidos sin alistar', async () => {
      await rutaPara(camilo, [3, 4]);
      await expect(camilo('iniciarRuta')).rejects.toThrow('Ponte en línea');
      await camilo('iniciarJornada');
      await expect(camilo('iniciarRuta')).rejects.toThrow('Faltan pedidos por alistar: PED-00004');
    });
    it('RF-11: exige prueba para entregar y motivo para fallar', async () => {
      await salir(camilo, [3, 5, 7]);
      const cerrar = (id, datos) => camilo('actualizarParada', { id, ...datos });
      await expect(cerrar(3, { estado: 'entregada' })).rejects.toMatchObject({ estado: 400 });
      await expect(cerrar(3, { estado: 'entregada', prueba: { tipo: 'foto', valor: 'data:text/html;base64,AAAA' } })).rejects.toThrow('imagen');
      await cerrar(3, { estado: 'entregada', prueba: { tipo: 'foto', valor: FOTO, recibe: 'Marta' } });
      expect(await vendedor('pruebaEntrega', { id: 3 })).toMatchObject([{ tipo: 'foto', imagen: FOTO, recibe: 'Marta', repartidor: 'Camilo Reparto' }]);
      await expect(cerrar(5, { estado: 'fallida' })).rejects.toThrow('motivo');
      await expect(cerrar(5, { estado: 'fallida', motivo: 'ausente' })).rejects.toThrow('Toma una foto');
      await expect(cerrar(5, { estado: 'fallida', motivo: 'ausente', foto: 'data:text/html;base64,AAAA' })).rejects.toThrow('no es válida');
      expect((await admin('obtenerPedido', { id: 5 })).estado).toBe('en_ruta');
      await cerrar(5, { estado: 'fallida', motivo: 'ausente', nota: 'Llamé dos veces', foto: FOTO });
      expect(await vendedor('pruebaEntrega', { id: 5 })).toMatchObject([{ tipo: 'novedad', imagen: FOTO, repartidor: 'Camilo Reparto' }]);
      const fallido = await admin('obtenerPedido', { id: 5 });
      expect(fallido).toMatchObject({ estado: 'fallido' });
      expect(fallido.historial.at(-1)).toMatchObject({ nota: 'Nadie recibió el pedido: Llamé dos veces', usuario: 'Camilo Reparto' });
      const { pin } = (await seguir(await enlace(7))).entrega;
      await cerrar(7, { estado: 'entregada', prueba: { tipo: 'pin', valor: pin } });
      const { resumen, ruta } = await camilo('miJornada');
      expect(resumen).toMatchObject({ total: 3, entregadas: 2, fallidas: 1, pendientes: 0, minutosRestantes: 0 });
      expect(ruta).toBeNull();
      expect(await camilo('miHistorial')).toMatchObject([{ total: 3, entregadas: 2, fallidas: 1 }]);
    });
    it('bloquea el código tras cinco intentos', async () => {
      await salir(camilo, [3]);
      const { pin } = (await seguir(await enlace(3))).entrega;
      const malo = pin === '0000' ? '1111' : '0000';
      const probar = (valor) => camilo('actualizarParada', { id: 3, estado: 'entregada', prueba: { tipo: 'pin', valor } });
      for (let i = 0; i < 5; i++) await expect(probar(malo)).rejects.toThrow('no coincide');
      await expect(probar(pin)).rejects.toThrow('bloqueado');
    });
    it('RNF-07: repetir un cambio no lo duplica y conserva la hora real', async () => {
      await salir(camilo, [3, 5]);
      const cambio = { id: 3, estado: 'fallida', motivo: 'acceso', fecha: '2026-03-10T14:20:00.000Z' };
      await camilo('actualizarParada', cambio);
      await camilo('actualizarParada', cambio);
      const { historial } = await admin('obtenerPedido', { id: 3 });
      expect(historial.filter((h) => h.estado === 'fallido')).toMatchObject([{ fecha: cambio.fecha }]);
      await camilo('actualizarParada', { id: 5, estado: 'fallida', motivo: 'otro', fecha: '2030-01-01T00:00:00Z' });
      expect((await admin('obtenerPedido', { id: 5 })).historial.at(-1).fecha).toBe(hora.toISOString());
    });
    it('un pedido fallido se reprograma y vuelve a salir', async () => {
      await salir(camilo, [3]);
      await camilo('actualizarParada', { id: 3, estado: 'fallida', motivo: 'ausente', foto: FOTO });
      await admin('reprogramarPedido', { id: 3, fechaEntrega: HOY });
      expect(await admin('obtenerPedido', { id: 3 })).toMatchObject({ estado: 'listo', rutaId: null });
      await rutaPara(camilo, [3]);
      await camilo('iniciarRuta');
      expect((await seguir(await enlace(3))).estado).toBe('en_ruta');
      await camilo('actualizarParada', { id: 3, estado: 'entregada', prueba: { tipo: 'firma', valor: FOTO } });
      expect((await admin('pruebaEntrega', { id: 3 })).map((p) => p.tipo)).toEqual(['firma', 'novedad']);
    });
    it('solo va hacia una parada a la vez', async () => {
      await salir(camilo, [3, 5]);
      await camilo('actualizarParada', { id: 3, estado: 'en_camino' });
      await camilo('actualizarParada', { id: 5, estado: 'en_camino' });
      expect((await camilo('miJornada')).ruta.paradas.map((p) => p.estado)).toEqual(['pendiente', 'en_camino']);
    });
    it('RF-12: recibe una parada prioritaria a mitad de ruta', async () => {
      const ruta = await salir(camilo, [3, 5]);
      await camilo('actualizarParada', { id: 3, estado: 'fallida', motivo: 'otro' });
      await camilo('leerAlertas');
      eventos.length = 0;
      await admin('editarRuta', { id: ruta.id, repartidorId: camilo.id, pedidoIds: [9, 5] });
      const { alertas, ruta: vigente } = await camilo('miJornada');
      expect(alertas[0].mensaje).toBe('Nueva parada en tu ruta: PED-00009 (prioritario).');
      expect(vigente.paradas.map((p) => p.pedidoId)).toEqual([3, 9, 5]);
      expect((await admin('obtenerPedido', { id: 9 })).estado).toBe('en_ruta');
      expect(eventos).toMatchObject([{ repartidores: [camilo.id] }]);
      await expect(admin('editarRuta', { id: ruta.id, repartidorId: diana.id, pedidoIds: [9, 5] })).rejects.toThrow('en curso');
      await expect(admin('editarRuta', { id: ruta.id, repartidorId: camilo.id, pedidoIds: [9, 5, 4] })).rejects.toThrow('no se puede agregar');
      await admin('editarRuta', { id: ruta.id, repartidorId: camilo.id, pedidoIds: [9] });
      expect(await admin('obtenerPedido', { id: 5 })).toMatchObject({ estado: 'listo', rutaId: null });
    });
    it('no termina la jornada con paradas abiertas; al terminar se borra su posición', async () => {
      await salir(camilo, [3]);
      await camilo('registrarPosicion', { lat: 4.64, lng: -74.07 });
      await expect(camilo('finalizarJornada')).rejects.toThrow('paradas abiertas');
      expect((await admin('monitoreo')).repartidores).toMatchObject([{ nombre: 'Camilo Reparto', posicion: { lat: 4.64 }, ruta: { paradas: [{ numero: 'PED-00003' }] } }]);
      await camilo('actualizarParada', { id: 3, estado: 'entregada', prueba: { tipo: 'firma', valor: FOTO } });
      await camilo('finalizarJornada');
      expect((await admin('monitoreo')).repartidores).toEqual([]);
      expect(almacen.listar('posiciones')).toEqual([]);
      await expect(camilo('registrarPosicion', { lat: 4.64, lng: -74.07 })).rejects.toThrow('Ponte en línea');
    });
  });

  describe('cliente', () => {
    it('RF-14: ve sus etapas sin iniciar sesión', async () => {
      const vista = await seguir(await enlace(3));
      expect(vista).toMatchObject({ empresa: 'Distribuidora La Sabana', numero: 'PED-00003', estado: 'listo', entrega: null });
      expect(vista.etapas.map((e) => Boolean(e.fecha))).toEqual([true, true, true, false, false]);
    });
    it('RF-15: en ruta ve al repartidor, su código y el tiempo estimado', async () => {
      await salir(camilo, [3, 5]);
      await camilo('registrarPosicion', { lat: 4.64, lng: -74.07 });
      const [primero, segundo] = await Promise.all([3, 5].map(async (id) => (await seguir(await enlace(id))).entrega));
      expect(primero).toMatchObject({ repartidor: 'Camilo', posicion: { lat: 4.64, lng: -74.07 }, entregasAntes: 0, destino: { lat: 4.6669 } });
      expect(primero.pin).toMatch(/^\d{4}$/);
      expect(segundo.entregasAntes).toBe(1);
      expect(segundo.minutos).toBeGreaterThan(primero.minutos);
    });
    it('RNF-03: no recibe ningún dato de los demás clientes', async () => {
      await salir(camilo);
      await camilo('registrarPosicion', { lat: 4.64, lng: -74.07 });
      const vista = JSON.stringify(await seguir(await enlace(3)));
      for (const id of [1, 2, 4, 5, 6, 7, 8]) {
        const ajeno = almacen.obtener('clientes', id);
        for (const campo of ['nombre', 'direccion', 'telefono', 'documento', 'referencia', 'lat', 'lng']) expect(vista).not.toContain(String(ajeno[campo]));
      }
      for (const id of LISTOS.slice(1)) expect(vista).not.toContain(almacen.obtener('pedidos', id).numero);
    });
    it('RNF-04: el enlace vence una hora después de la entrega', async () => {
      await salir(camilo, [3]);
      const token = await enlace(3);
      expect(token).toMatch(/^[0-9a-f]{64}$/);
      await camilo('actualizarParada', { id: 3, estado: 'entregada', prueba: { tipo: 'foto', valor: FOTO } });
      expect((await seguir(token)).estado).toBe('entregado');
      hora = new Date(hora.getTime() + 61 * 60_000);
      await expect(seguir(token)).rejects.toMatchObject({ estado: 404 });
      await expect(seguir('inventado')).rejects.toMatchObject({ estado: 404 });
    });
    it('RF-16: avisa al salir y una sola vez al acercarse', async () => {
      await salir(camilo, [3, 5]);
      expect(almacen.filtrar('notificaciones', 'tipo', 'despacho')).toMatchObject([{ pedidoId: 3, canal: 'whatsapp', destino: '573005550103', estado: 'pendiente' }, { pedidoId: 5 }]);
      await camilo('actualizarParada', { id: 3, estado: 'en_camino' });
      await camilo('registrarPosicion', { lat: 4.6352, lng: -74.0817 });
      expect(almacen.filtrar('notificaciones', 'tipo', 'cerca')).toHaveLength(0);
      for (let i = 0; i < 2; i++) await camilo('registrarPosicion', { lat: 4.6660, lng: -74.0540 });
      const [aviso] = almacen.filtrar('notificaciones', 'tipo', 'cerca');
      expect(almacen.filtrar('notificaciones', 'tipo', 'cerca')).toHaveLength(1);
      expect(aviso).toMatchObject({ pedidoId: 3 });
      await vendedor('marcarNotificacion', { id: aviso.id, estado: 'enviada' });
      expect((await vendedor('listarNotificaciones'))[0]).toMatchObject({ estado: 'enviada', numero: 'PED-00003' });
    });
  });

  describe('RNF-05 y RNF-11: aislamiento', () => {
    const propias = ['sesionActual', 'cerrarSesion', 'cambiarClave'];
    it('el repartidor no puede ejecutar nada de la oficina', async () => {
      const ajenas = Object.entries(OPERACIONES).filter(([n, o]) => !o.publica && o.modulo !== 'reparto' && !propias.includes(n)).map(([n]) => n);
      expect(ajenas.length).toBeGreaterThan(25);
      for (const nombre of ajenas) await expect(camilo(nombre, { id: 3 }), nombre).rejects.toMatchObject({ estado: 403 });
    });
    it('la oficina no puede actuar como repartidor', async () => {
      for (const [nombre, { modulo }] of Object.entries(OPERACIONES)) {
        if (modulo === 'reparto') await expect(admin(nombre, { id: 3 }), nombre).rejects.toMatchObject({ estado: 403 });
      }
    });
    it('un repartidor no ve ni toca lo de otro', async () => {
      await salir(camilo, [3, 5]);
      await camilo('actualizarParada', { id: 5, estado: 'fallida', motivo: 'otro' });
      expect(await diana('miJornada', { repartidorId: camilo.id })).toMatchObject({ ruta: null, resumen: { total: 0 }, alertas: [] });
      expect(await diana('miHistorial')).toEqual([]);
      await expect(diana('actualizarParada', { id: 3, estado: 'fallida', motivo: 'otro' })).rejects.toMatchObject({ estado: 404 });
    });
    it('cada canal en vivo recibe solo lo suyo', async () => {
      const [deAdmin, deCamilo, deDiana] = await Promise.all([admin, camilo, diana].map(({ token }) => servicio.autorizarCanal({ token })));
      const deCliente = await servicio.autorizarCanal({ seguimiento: await enlace(3) });
      const evento = { pedidos: [3], repartidores: [camilo.id] };
      expect([deAdmin, deCamilo, deDiana, deCliente].map((f) => f(evento))).toEqual([true, true, false, true]);
      expect(deCliente({ pedidos: [5], repartidores: [camilo.id] })).toBe(false);
      await expect(servicio.autorizarCanal({ token: 'x' })).rejects.toMatchObject({ estado: 401 });
      await expect(servicio.autorizarCanal({ seguimiento: 'x' })).rejects.toMatchObject({ estado: 404 });
    });
  });
});
