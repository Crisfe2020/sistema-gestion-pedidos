import { cifrarClave } from './seguridad.js';
import { calcularTotales, RUTA } from './reglas.js';

export const CUENTAS_DEMO = [
  { nombre: 'Laura Admin', correo: 'admin@pedidos.local', clave: 'Admin2026', rol: 'admin' },
  { nombre: 'Andrés Ventas', correo: 'ventas@pedidos.local', clave: 'Ventas2026', rol: 'vendedor' },
];

const CLIENTES = [
  ['Tienda La Esquina', '900123456-1', 'compras@laesquina.example', '601 555 0101', 'Cra 15 # 42-10', 'Bogotá'],
  ['Restaurante El Fogón', '900234567-2', 'cocina@elfogon.example', '604 555 0102', 'Cl 10 # 38-22', 'Medellín'],
  ['Cafetería Andina', '900345678-3', 'hola@andina.example', '602 555 0103', 'Av 6N # 23-61', 'Cali'],
  ['Hotel Mirador', '900456789-4', 'almacen@mirador.example', '605 555 0104', 'Cra 1 # 5-80', 'Santa Marta'],
];

const PRODUCTOS = [
  ['CAF-500', 'Café del Huila 500 g', 28500, 5, 120, 20],
  ['PAN-1K', 'Panela orgánica 1 kg', 7200, 0, 200, 30],
  ['CHO-250', 'Chocolate de mesa 250 g', 9800, 5, 85, 15],
  ['ARR-5K', 'Arroz blanco 5 kg', 24900, 0, 60, 10],
  ['ACE-3L', 'Aceite de girasol 3 L', 38900, 19, 42, 8],
  ['GAL-12', 'Galletas de avena x12', 11400, 19, 6, 12],
];

// [cliente, [[producto, cantidad]...], descuento, etapa, días atrás]
const PEDIDOS = [
  [1, [[1, 6], [2, 10]], 0, 'entregado', 6],
  [2, [[4, 5], [5, 4]], 5, 'entregado', 5],
  [3, [[1, 12], [3, 8]], 10, 'enviado', 3],
  [4, [[6, 5], [1, 4]], 0, 'en_preparacion', 2],
  [1, [[2, 15]], 0, 'confirmado', 1],
  [2, [[5, 3], [3, 6], [4, 2]], 0, 'pendiente', 0],
];

export async function crearCuentas(almacen, cuentas) {
  const nuevas = cuentas.filter(({ correo }) => !almacen.buscar('usuarios', 'correo', correo));
  const cifradas = await Promise.all(nuevas.map(async (cuenta) => ({ ...cuenta, activo: true, clave: await cifrarClave(cuenta.clave) })));
  for (const cuenta of cifradas) almacen.guardar('usuarios', cuenta);
}

/** Carga datos ficticios una sola vez, cuando el almacén no tiene usuarios. */
export async function sembrarDemo(almacen, ahora = new Date()) {
  if (almacen.listar('usuarios').length > 0) return false;
  await crearCuentas(almacen, CUENTAS_DEMO);
  almacen.transaccion(() => {
    for (const [nombre, documento, correo, telefono, direccion, ciudad] of CLIENTES) {
      almacen.guardar('clientes', { nombre, documento, correo, telefono, direccion, ciudad, activo: true });
    }
    for (const [codigo, nombre, precio, iva, existencias, minimo] of PRODUCTOS) {
      almacen.guardar('productos', { codigo, nombre, precio, iva, existencias, minimo, activo: true });
    }
    for (const pedido of PEDIDOS) guardarPedidoDemo(almacen, pedido, ahora);
  });
  return true;
}

function guardarPedidoDemo(almacen, [clienteId, lineas, descuentoPct, estado, diasAtras], ahora) {
  const creado = new Date(ahora.getTime() - diasAtras * 24 * 60 * 60 * 1000).toISOString();
  const items = lineas.map(([productoId, cantidad]) => {
    const { nombre, precio, iva } = almacen.obtener('productos', productoId);
    return { productoId, nombre, precio, iva, cantidad };
  });
  const etapas = RUTA.slice(0, RUTA.indexOf(estado) + 1);
  const historial = etapas.map((etapa) => ({ estado: etapa, fecha: creado, usuario: 'Andrés Ventas', nota: '' }));
  const base = { clienteId, items, descuentoPct, notas: '', ...calcularTotales(items, descuentoPct), numero: '', estado, creado, historial };
  const guardado = almacen.guardar('pedidos', base);
  almacen.guardar('pedidos', { ...guardado, numero: `PED-${String(guardado.id).padStart(5, '0')}` });
}
