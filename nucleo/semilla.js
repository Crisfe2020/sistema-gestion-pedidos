import { diaDe } from './fechas.js';
import { cifrarClave } from './seguridad.js';
import { calcularTotales, RUTA } from './reglas.js';
import { ServicioBase } from './servicio-base.js';

export const CUENTAS_DEMO = [
  { nombre: 'Laura Admin', correo: 'admin@pedidos.local', clave: 'Admin2026', rol: 'admin' },
  { nombre: 'Andrés Ventas', correo: 'ventas@pedidos.local', clave: 'Ventas2026', rol: 'vendedor' },
  { nombre: 'Camilo Reparto', correo: 'repartidor@pedidos.local', clave: 'Reparto2026', rol: 'repartidor' },
  { nombre: 'Diana Rutas', correo: 'repartidor2@pedidos.local', clave: 'Reparto2026', rol: 'repartidor' },
];

const CLIENTES = [
  ['Tienda La Esquina', '900123456-1', 'compras@laesquina.example', '300 555 0101', 'Carrera 15 # 42-10', 'Teusaquillo', 'Local esquinero', 4.6325, -74.0705],
  ['Restaurante El Fogón', '900234567-2', 'cocina@elfogon.example', '300 555 0102', 'Calle 57 # 9-24', 'Chapinero', 'Entrada por el parqueadero', 4.6435, -74.0633],
  ['Cafetería Andina', '900345678-3', 'hola@andina.example', '300 555 0103', 'Carrera 11 # 82-51', 'El Retiro', 'Segundo piso', 4.6669, -74.0533],
  ['Hotel Mirador', '900456789-4', 'almacen@mirador.example', '300 555 0104', 'Calle 100 # 14-46', 'Chicó Norte', 'Recepción de mercancía', 4.6842, -74.0466],
  ['Minimercado Galerías', '900567890-5', 'pedidos@galerias.example', '300 555 0105', 'Calle 53 # 24-18', 'Galerías', 'Frente al parque', 4.6421, -74.0757],
  ['Panadería San Luis', '900678901-6', 'hola@sanluis.example', '300 555 0106', 'Carrera 17 # 61-30', 'San Luis', 'Timbre azul', 4.6497, -74.0689],
  ['Colegio Los Nogales', '900789012-7', 'cocina@nogales.example', '300 555 0107', 'Calle 127 # 19-40', 'La Calleja', 'Portería 2', 4.7043, -74.0494],
  ['Bistró Usaquén', '900890123-8', 'compras@bistro.example', '300 555 0108', 'Carrera 6 # 119-24', 'Usaquén', 'Casa de dos pisos', 4.6954, -74.0308],
];

const PRODUCTOS = [
  ['CAF-500', 'Café del Huila 500 g', 28500, 5, 120, 20],
  ['PAN-1K', 'Panela orgánica 1 kg', 7200, 0, 200, 30],
  ['CHO-250', 'Chocolate de mesa 250 g', 9800, 5, 85, 15],
  ['ARR-5K', 'Arroz blanco 5 kg', 24900, 0, 60, 10],
  ['ACE-3L', 'Aceite de girasol 3 L', 38900, 19, 42, 8],
  ['GAL-12', 'Galletas de avena x12', 11400, 19, 6, 12],
];

// [cliente, [[producto, cantidad]...], descuento, etapa, días atrás, prioridad]
const PEDIDOS = [
  [1, [[1, 6], [2, 10]], 0, 'entregado', 6],
  [2, [[4, 5], [5, 4]], 5, 'entregado', 5],
  [3, [[1, 12], [3, 8]], 10, 'listo', 0],
  [4, [[6, 5], [1, 4]], 0, 'en_preparacion', 0],
  [1, [[2, 15]], 0, 'listo', 0],
  [2, [[5, 3], [3, 6], [4, 2]], 0, 'pendiente', 0],
  [5, [[2, 8], [4, 3]], 0, 'listo', 0],
  [6, [[1, 2], [3, 5]], 0, 'listo', 0],
  [7, [[4, 6], [2, 12]], 5, 'listo', 0, true],
  [8, [[1, 5], [6, 3]], 0, 'en_preparacion', 0],
];

/** Las claves de demostración son públicas: cifrarlas despacio solo demora la primera apertura. */
const ITERACIONES_DEMO = 1000;

export async function crearCuentas(almacen, cuentas, iteraciones) {
  const nuevas = cuentas.filter(({ correo }) => !almacen.buscar('usuarios', 'correo', correo));
  const cifradas = await Promise.all(nuevas.map(async (cuenta) => ({ ...cuenta, activo: true, clave: await cifrarClave(cuenta.clave, iteraciones) })));
  for (const cuenta of cifradas) almacen.guardar('usuarios', cuenta);
}

/** Carga datos ficticios una sola vez, cuando el almacén no tiene usuarios. */
export async function sembrarDemo(almacen, ahora = new Date()) {
  const nuevo = almacen.listar('usuarios').length === 0;
  await crearCuentas(almacen, CUENTAS_DEMO, ITERACIONES_DEMO); // agrega las que falten en bases anteriores
  if (!nuevo) return false;
  const base = new ServicioBase({ almacen, ahora: () => ahora });
  almacen.transaccion(() => {
    almacen.guardar('configuracion', { id: 1, empresa: 'Distribuidora La Sabana', direccion: 'Carrera 30 # 45-12', lat: 4.6352, lng: -74.0817 });
    for (const [nombre, documento, correo, telefono, direccion, barrio, referencia, lat, lng] of CLIENTES) {
      almacen.guardar('clientes', { nombre, documento, correo, telefono, direccion, ciudad: 'Bogotá', barrio, referencia, lat, lng, activo: true });
    }
    for (const [codigo, nombre, precio, iva, existencias, minimo] of PRODUCTOS) {
      almacen.guardar('productos', { codigo, nombre, precio, iva, existencias, minimo, activo: true });
    }
    for (const pedido of PEDIDOS) guardarPedidoDemo(base, pedido, ahora);
  });
  return true;
}

function guardarPedidoDemo(base, [clienteId, lineas, descuentoPct, estado, diasAtras, prioridad = false], ahora) {
  const { almacen } = base;
  const creado = new Date(ahora.getTime() - diasAtras * 24 * 60 * 60 * 1000).toISOString();
  const items = lineas.map(([productoId, cantidad]) => {
    const { codigo, nombre, precio, iva } = almacen.obtener('productos', productoId);
    return { productoId, codigo, nombre, precio, iva, cantidad, observacion: '' };
  });
  const etapas = RUTA.slice(0, RUTA.indexOf(estado) + 1);
  const historial = etapas.map((etapa) => ({ estado: etapa, fecha: creado, usuario: 'Andrés Ventas', nota: '' }));
  const entrega = { fechaEntrega: diaDe(creado), prioridad, rutaId: null };
  const datos = { clienteId, items, descuentoPct, ...entrega, notas: '', ...calcularTotales(items, descuentoPct), numero: '', estado, creado, historial };
  const guardado = almacen.guardar('pedidos', datos);
  const pedido = almacen.guardar('pedidos', { ...guardado, numero: `PED-${String(guardado.id).padStart(5, '0')}` });
  base.crearSeguimiento(pedido);
  if (estado === 'entregado') base.vencerSeguimiento(pedido.id);
}
