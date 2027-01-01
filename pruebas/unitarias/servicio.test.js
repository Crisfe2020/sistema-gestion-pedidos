import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AlmacenMemoria } from '../../nucleo/almacen-memoria.js';
import { CUENTAS_DEMO, sembrarDemo } from '../../nucleo/semilla.js';
import { ServicioPedidos } from '../../nucleo/servicio.js';
import { AlmacenSqlite } from '../../servidor/almacen-sqlite.js';

// Derivación barata para que la suite sea rápida; el costo real se prueba en seguridad.test.js y en integración.
vi.mock('../../nucleo/seguridad.js', async (original) => {
  const real = await original();
  return { ...real, cifrarClave: (clave) => real.cifrarClave(clave, 1000) };
});

const [ADMIN, VENDEDOR] = CUENTAS_DEMO;

// El mismo contrato se comprueba en los dos almacenes: web/escritorio y móvil.
describe.each([
  ['memoria', () => new AlmacenMemoria()],
  ['sqlite', () => new AlmacenSqlite()],
])('ServicioPedidos con almacén %s', (_nombre, crear) => {
  let almacen, servicio, hora, admin, vendedor;
  const como = (token) => (nombre, datos) => servicio.ejecutar(nombre, datos, token);
  const existencias = async (id) => (await admin('listarProductos')).find((p) => p.id === id).existencias;
  const pedido = (cambios) => ({ clienteId: 1, items: [{ productoId: 1, cantidad: 2 }], ...cambios });

  beforeEach(async () => {
    hora = new Date('2026-03-10T21:00:00Z');
    almacen = crear();
    await sembrarDemo(almacen, hora);
    servicio = new ServicioPedidos(almacen, { ahora: () => hora });
    admin = como((await servicio.ejecutar('iniciarSesion', ADMIN)).token);
    vendedor = como((await servicio.ejecutar('iniciarSesion', VENDEDOR)).token);
  });
  afterEach(() => almacen.cerrar?.());

  describe('sesión', () => {
    it('no expone la clave ni guarda el token en claro', async () => {
      const { token, usuario } = await servicio.ejecutar('iniciarSesion', ADMIN);
      expect(usuario).not.toHaveProperty('clave');
      expect(almacen.listar('sesiones').map((s) => s.id)).not.toContain(token);
      expect(await admin('sesionActual')).toMatchObject({ correo: ADMIN.correo });
    });
    it('responde igual ante correo inexistente y clave errónea', async () => {
      const mensaje = 'El correo o la contraseña no coinciden.';
      await expect(servicio.ejecutar('iniciarSesion', { correo: 'nadie@x.co', clave: 'Admin2026' })).rejects.toThrow(mensaje);
      await expect(servicio.ejecutar('iniciarSesion', { correo: ADMIN.correo })).rejects.toThrow(mensaje);
    });
    it('bloquea tras cinco intentos y se libera al minuto', async () => {
      const fallar = () => servicio.ejecutar('iniciarSesion', { correo: ADMIN.correo, clave: 'mala' });
      for (let i = 0; i < 5; i++) await expect(fallar()).rejects.toMatchObject({ estado: 401 });
      await expect(servicio.ejecutar('iniciarSesion', ADMIN)).rejects.toMatchObject({ estado: 429 });
      hora = new Date(hora.getTime() + 61_000);
      await expect(servicio.ejecutar('iniciarSesion', ADMIN)).resolves.toHaveProperty('token');
    });
    it('vence a las ocho horas', async () => {
      hora = new Date(hora.getTime() + 8 * 3600_000 + 1);
      await expect(admin('resumen')).rejects.toMatchObject({ estado: 401 });
    });
    it('exige sesión y rechaza operaciones que no están en el contrato', async () => {
      await expect(servicio.ejecutar('listarPedidos')).rejects.toMatchObject({ estado: 401 });
      await expect(servicio.ejecutar('constructor')).rejects.toMatchObject({ estado: 404 });
    });
    it('cerrar sesión invalida el token', async () => {
      await admin('cerrarSesion');
      await expect(admin('resumen')).rejects.toMatchObject({ estado: 401 });
    });
    it('cambiar la clave cierra las demás sesiones', async () => {
      const otra = como((await servicio.ejecutar('iniciarSesion', ADMIN)).token);
      await expect(admin('cambiarClave', { actual: 'mala', nueva: 'Nueva2026' })).rejects.toThrow('actual no es correcta');
      await admin('cambiarClave', { actual: ADMIN.clave, nueva: 'Nueva2026' });
      await expect(otra('resumen')).rejects.toMatchObject({ estado: 401 });
      await expect(admin('resumen')).resolves.toBeDefined();
      await expect(servicio.ejecutar('iniciarSesion', { ...ADMIN, clave: 'Nueva2026' })).resolves.toHaveProperty('token');
    });
  });

  describe('permisos', () => {
    it.each(['crearProducto', 'editarProducto', 'reponerProducto', 'eliminarProducto', 'eliminarCliente', 'listarUsuarios', 'crearUsuario', 'editarUsuario'])('el vendedor no puede %s', async (nombre) => {
      await expect(vendedor(nombre, { id: 1 })).rejects.toMatchObject({ estado: 403 });
    });
  });

  describe('catálogos', () => {
    it('crea, busca sin tildes, edita y elimina un cliente', async () => {
      const cliente = await vendedor('crearCliente', { nombre: 'Lácteos Ñandú', documento: '123' });
      expect(await vendedor('listarClientes', { texto: 'nandu' })).toHaveLength(1);
      await vendedor('editarCliente', { ...cliente, ciudad: 'Tunja' });
      expect((await vendedor('listarClientes', { texto: 'tunja' }))[0].id).toBe(cliente.id);
      await admin('eliminarCliente', { id: cliente.id });
      expect(await vendedor('listarClientes', { texto: 'nandu' })).toHaveLength(0);
      await expect(vendedor('editarCliente', cliente)).rejects.toMatchObject({ estado: 404 });
    });
    it('rechaza documentos y códigos repetidos', async () => {
      await expect(admin('crearCliente', { nombre: 'Otro', documento: '900123456-1' })).rejects.toMatchObject({ estado: 409 });
      await expect(admin('crearProducto', { nombre: 'Otro', codigo: 'caf-500', precio: 1, iva: 0, existencias: 0 })).rejects.toMatchObject({ estado: 409 });
    });
    it.each([{ precio: 0 }, { precio: 10.5 }, { existencias: -1 }, { iva: 7 }, { nombre: ' ' }])('rechaza un producto con %o', async (cambio) => {
      const base = { nombre: 'Té', codigo: 'TE', precio: 100, iva: 19, existencias: 1, minimo: 0 };
      await expect(admin('crearProducto', { ...base, ...cambio })).rejects.toMatchObject({ estado: 400 });
    });
    it('reponer suma a las existencias actuales y quita el aviso', async () => {
      const [producto] = await admin('listarProductos', { texto: 'CAF-500' });
      await admin('editarProducto', { ...producto, existencias: 3, minimo: 10 });
      await vendedor('crearPedido', pedido({ items: [{ productoId: producto.id, cantidad: 2 }] }));
      expect((await admin('resumen')).existenciasBajas.map((p) => p.id)).toContain(producto.id);
      expect(await admin('reponerProducto', { id: producto.id, cantidad: '20' })).toMatchObject({ existencias: 21 });
      expect(await existencias(producto.id)).toBe(21);
      expect((await admin('resumen')).existenciasBajas.map((p) => p.id)).not.toContain(producto.id);
      for (const cantidad of [0, -5, 1.5, '', undefined]) await expect(admin('reponerProducto', { id: producto.id, cantidad })).rejects.toMatchObject({ estado: 400 });
      await admin('eliminarProducto', { id: producto.id });
      await expect(admin('reponerProducto', { id: producto.id, cantidad: 5 })).rejects.toMatchObject({ estado: 404 });
    });
    it('edita y elimina un producto sin alterar pedidos previos', async () => {
      const [producto] = await admin('listarProductos', { texto: 'CAF-500' });
      await admin('editarProducto', { ...producto, precio: 99_999 });
      await admin('eliminarProducto', { id: producto.id });
      const previo = await admin('obtenerPedido', { id: 1 });
      expect(previo.items[0]).toMatchObject({ nombre: producto.nombre, precio: producto.precio });
      await expect(admin('crearPedido', pedido())).rejects.toMatchObject({ estado: 404 });
    });
  });

  describe('pedidos', () => {
    it('crea con número, totales e historial y descuenta existencias', async () => {
      const antes = await existencias(1);
      const nuevo = await vendedor('crearPedido', pedido({ descuentoPct: 10, notas: 'Portería' }));
      expect(nuevo).toMatchObject({ numero: 'PED-00011', estado: 'pendiente', subtotal: 57_000, descuento: 5_700, iva: 2_565, total: 53_865, notas: 'Portería' });
      expect(nuevo.cliente.nombre).toBe('Tienda La Esquina');
      expect(nuevo.historial).toMatchObject([{ estado: 'pendiente', usuario: VENDEDOR.nombre }]);
      expect(await existencias(1)).toBe(antes - 2);
    });
    it('revierte todo si falta existencia en una línea', async () => {
      const antes = await existencias(1);
      const items = [{ productoId: 1, cantidad: 5 }, { productoId: 6, cantidad: 999 }];
      await expect(vendedor('crearPedido', pedido({ items }))).rejects.toMatchObject({ estado: 409, message: expect.stringContaining('Solo quedan 6') });
      expect(await existencias(1)).toBe(antes);
      expect((await vendedor('listarPedidos')).total).toBe(10);
    });
    it.each([
      { items: [] }, { items: null }, { items: [{ productoId: 1, cantidad: 0 }] }, { items: [{ productoId: 1, cantidad: -3 }] },
      { items: [{ productoId: 1, cantidad: 1 }, { productoId: 1, cantidad: 1 }] }, { descuentoPct: 101 }, { clienteId: 'x' }, { fechaEntrega: '2026-02-30' }, { fechaEntrega: '2026-03-09' },
      { items: Array(101).fill({ productoId: 1, cantidad: 1 }) },
    ])('rechaza datos inválidos %#', async (cambio) => {
      await expect(vendedor('crearPedido', pedido(cambio))).rejects.toMatchObject({ estado: 400 });
    });
    it('ignora el precio enviado por el cliente', async () => {
      const nuevo = await vendedor('crearPedido', pedido({ items: [{ productoId: 1, cantidad: 1, precio: 1 }], total: 1 }));
      expect(nuevo.subtotal).toBe(28_500);
    });
    it('no admite clientes eliminados en pedidos nuevos', async () => {
      await admin('eliminarCliente', { id: 1 });
      await expect(admin('crearPedido', pedido())).rejects.toThrow('ya no está activo');
    });
    it('editar ajusta las existencias a la nueva cantidad', async () => {
      const antes = await existencias(1);
      const nuevo = await vendedor('crearPedido', pedido());
      await vendedor('editarPedido', pedido({ id: nuevo.id, items: [{ productoId: 1, cantidad: 7 }] }));
      expect(await existencias(1)).toBe(antes - 7);
      await expect(vendedor('editarPedido', pedido({ id: nuevo.id, items: [{ productoId: 1, cantidad: 9999 }] }))).rejects.toMatchObject({ estado: 409 });
      expect(await existencias(1)).toBe(antes - 7);
    });
    it('la oficina alista el pedido, pero no puede darlo por entregado', async () => {
      const { id } = await vendedor('crearPedido', pedido());
      for (const estado of ['en_preparacion', 'listo']) await admin('cambiarEstado', { id, estado });
      await expect(admin('cambiarEstado', { id, estado: 'en_ruta' })).rejects.toMatchObject({ estado: 409 });
      const final = await vendedor('obtenerPedido', { id });
      expect(final.estado).toBe('listo');
      expect(final.historial).toHaveLength(3);
      expect(final.historial.at(-1).usuario).toBe(ADMIN.nombre);
    });
    it('rechaza saltos de etapa y ediciones tardías', async () => {
      const { id } = await vendedor('crearPedido', pedido());
      await expect(vendedor('cambiarEstado', { id, estado: 'listo' })).rejects.toMatchObject({ estado: 409 });
      await expect(vendedor('cambiarEstado', { id, estado: 'nada' })).rejects.toThrow('desconocido');
      await vendedor('cambiarEstado', { id, estado: 'en_preparacion' });
      await expect(vendedor('editarPedido', pedido({ id }))).rejects.toMatchObject({ estado: 409 });
    });
    it('cancelar devuelve las existencias una sola vez', async () => {
      const antes = await existencias(1);
      const { id } = await vendedor('crearPedido', pedido());
      await vendedor('cambiarEstado', { id, estado: 'cancelado', nota: 'Error' });
      await expect(vendedor('cambiarEstado', { id, estado: 'cancelado' })).rejects.toMatchObject({ estado: 409 });
      expect(await existencias(1)).toBe(antes);
    });
    it('filtra, busca y pagina', async () => {
      expect((await vendedor('listarPedidos', { estado: 'entregado' })).total).toBe(2);
      expect((await vendedor('listarPedidos', { texto: 'fogon' })).total).toBe(2);
      for (let i = 0; i < 15; i++) await vendedor('crearPedido', pedido());
      const segunda = await vendedor('listarPedidos', { pagina: 2 });
      expect(segunda).toMatchObject({ total: 25, paginas: 2, pagina: 2 });
      expect(segunda.pedidos.map((p) => p.numero)).toEqual(['PED-00005', 'PED-00004', 'PED-00003', 'PED-00002', 'PED-00001']);
    });
    it('lista sin líneas ni historial y los trae al consultar uno', async () => {
      const [primero] = (await vendedor('listarPedidos')).pedidos;
      expect(primero).not.toHaveProperty('items');
      expect(primero).not.toHaveProperty('historial');
      expect((await vendedor('obtenerPedido', { id: primero.id })).items).toHaveLength(2);
    });
    it('responde 404 si no existe', () => expect(vendedor('obtenerPedido', { id: 999 })).rejects.toMatchObject({ estado: 404 }));
  });

  describe('resumen', () => {
    it('no cuenta cancelados y usa el día de Colombia', async () => {
      const base = await admin('resumen');
      expect(base.pedidosMes).toBe(10);
      hora = new Date('2026-03-11T03:00:00Z'); // 10 de marzo, 10 p. m. en Bogotá
      const { id, total } = await vendedor('crearPedido', pedido());
      const despues = await admin('resumen');
      expect(despues.ventasMes).toBe(base.ventasMes + total);
      expect(despues.dias.at(-1)).toEqual({ dia: '2026-03-10', total: base.dias.at(-1).total + total });
      await vendedor('cambiarEstado', { id, estado: 'cancelado' });
      expect((await admin('resumen')).ventasMes).toBe(base.ventasMes);
    });
    it('avisa de los productos bajo el mínimo', async () => {
      expect((await admin('resumen')).existenciasBajas.map((p) => p.codigo)).toEqual(['GAL-12']);
    });
  });

  describe('usuarios', () => {
    const nuevo = { nombre: 'Eva', correo: 'eva@x.co', rol: 'vendedor', clave: 'Clave2026' };
    it('crea y desactiva; la sesión abierta deja de servir', async () => {
      const creado = await admin('crearUsuario', nuevo);
      expect(creado).not.toHaveProperty('clave');
      const eva = como((await servicio.ejecutar('iniciarSesion', nuevo)).token);
      await admin('editarUsuario', { ...creado, activo: false });
      await expect(eva('resumen')).rejects.toMatchObject({ estado: 401 });
      await expect(servicio.ejecutar('iniciarSesion', nuevo)).rejects.toMatchObject({ estado: 401 });
    });
    it('valida rol, clave y correo repetido', async () => {
      await expect(admin('crearUsuario', { ...nuevo, rol: 'jefe' })).rejects.toMatchObject({ estado: 400 });
      await expect(admin('crearUsuario', { ...nuevo, clave: '123' })).rejects.toMatchObject({ estado: 400 });
      await expect(admin('crearUsuario', { ...nuevo, correo: ADMIN.correo })).rejects.toMatchObject({ estado: 409 });
    });
    it('impide que el administrador se bloquee a sí mismo', async () => {
      const [yo] = await admin('listarUsuarios');
      await expect(admin('editarUsuario', { ...yo, rol: 'vendedor' })).rejects.toThrow('tu propia cuenta');
      await expect(admin('editarUsuario', { ...yo, activo: false })).rejects.toThrow('tu propia cuenta');
    });
  });

  it('la semilla no se repite', async () => expect(await sembrarDemo(almacen)).toBe(false));
});

describe('AlmacenMemoria con persistencia', () => {
  it('conserva los datos al reabrir y no guarda transacciones fallidas', () => {
    let disco = null;
    const persistencia = { leer: () => disco, escribir: (texto) => { disco = texto; } };
    const uno = new AlmacenMemoria(persistencia);
    uno.guardar('clientes', { nombre: 'Ana' });
    expect(() => uno.transaccion(() => { uno.guardar('clientes', { nombre: 'Luis' }); throw new Error('x'); })).toThrow('x');
    const dos = new AlmacenMemoria(persistencia);
    expect(dos.listar('clientes')).toEqual([{ id: 1, nombre: 'Ana' }]);
    expect(dos.guardar('clientes', { nombre: 'Eva' }).id).toBe(2);
  });
});

it('AlmacenSqlite rechaza columnas desconocidas', () => {
  const almacen = new AlmacenSqlite();
  expect(() => almacen.buscar('clientes', '1=1 --', 1)).toThrow('Columna desconocida');
  almacen.cerrar();
});
