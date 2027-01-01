/**
 * Contrato único del sistema. El servidor crea sus rutas con esta tabla, el
 * cliente HTTP sus llamadas, y el modo local ejecuta el mismo método del servicio.
 *
 * Sin `roles`, la operación es solo para la oficina: olvidar declararlos nunca abre
 * datos a un repartidor. `modulo` indica qué servicio la atiende.
 */
const ADMIN = ['admin'];
export const OFICINA = ['admin', 'vendedor'];
const TODOS = ['admin', 'vendedor', 'repartidor'];
const REPARTO = ['repartidor'];

export const OPERACIONES = {
  iniciarSesion: { metodo: 'POST', ruta: '/sesion', publica: true },
  sesionActual: { metodo: 'GET', ruta: '/sesion', roles: TODOS },
  cerrarSesion: { metodo: 'DELETE', ruta: '/sesion', roles: TODOS },
  cambiarClave: { metodo: 'PUT', ruta: '/sesion/clave', roles: TODOS },

  resumen: { metodo: 'GET', ruta: '/resumen' },

  listarClientes: { metodo: 'GET', ruta: '/clientes' },
  crearCliente: { metodo: 'POST', ruta: '/clientes' },
  editarCliente: { metodo: 'PUT', ruta: '/clientes/:id' },
  eliminarCliente: { metodo: 'DELETE', ruta: '/clientes/:id', roles: ADMIN },

  listarProductos: { metodo: 'GET', ruta: '/productos' },
  crearProducto: { metodo: 'POST', ruta: '/productos', roles: ADMIN },
  editarProducto: { metodo: 'PUT', ruta: '/productos/:id', roles: ADMIN },
  reponerProducto: { metodo: 'POST', ruta: '/productos/:id/reponer', roles: ADMIN },
  eliminarProducto: { metodo: 'DELETE', ruta: '/productos/:id', roles: ADMIN },

  listarPedidos: { metodo: 'GET', ruta: '/pedidos' },
  obtenerPedido: { metodo: 'GET', ruta: '/pedidos/:id' },
  crearPedido: { metodo: 'POST', ruta: '/pedidos' },
  editarPedido: { metodo: 'PUT', ruta: '/pedidos/:id' },
  cambiarEstado: { metodo: 'POST', ruta: '/pedidos/:id/estado' },
  reprogramarPedido: { metodo: 'POST', ruta: '/pedidos/:id/reprogramar' },
  pruebaEntrega: { metodo: 'GET', ruta: '/pedidos/:id/prueba' },

  listarUsuarios: { metodo: 'GET', ruta: '/usuarios', roles: ADMIN },
  crearUsuario: { metodo: 'POST', ruta: '/usuarios', roles: ADMIN },
  editarUsuario: { metodo: 'PUT', ruta: '/usuarios/:id', roles: ADMIN },

  pedidosDelDia: { modulo: 'despacho', metodo: 'GET', ruta: '/despacho/pedidos' },
  cargaDelDia: { modulo: 'despacho', metodo: 'GET', ruta: '/despacho/carga' },
  listarRutas: { modulo: 'despacho', metodo: 'GET', ruta: '/rutas' },
  planificarRutas: { modulo: 'despacho', metodo: 'POST', ruta: '/rutas/planificar', roles: ADMIN },
  crearRuta: { modulo: 'despacho', metodo: 'POST', ruta: '/rutas', roles: ADMIN },
  editarRuta: { modulo: 'despacho', metodo: 'PUT', ruta: '/rutas/:id', roles: ADMIN },
  optimizarRuta: { modulo: 'despacho', metodo: 'POST', ruta: '/rutas/:id/optimizar', roles: ADMIN },
  eliminarRuta: { modulo: 'despacho', metodo: 'DELETE', ruta: '/rutas/:id', roles: ADMIN },
  monitoreo: { modulo: 'despacho', metodo: 'GET', ruta: '/monitoreo' },
  listarNotificaciones: { modulo: 'despacho', metodo: 'GET', ruta: '/notificaciones' },
  marcarNotificacion: { modulo: 'despacho', metodo: 'PUT', ruta: '/notificaciones/:id' },
  geocodificar: { modulo: 'despacho', metodo: 'POST', ruta: '/geocodificar' },
  obtenerConfiguracion: { modulo: 'despacho', metodo: 'GET', ruta: '/configuracion' },
  guardarConfiguracion: { modulo: 'despacho', metodo: 'PUT', ruta: '/configuracion', roles: ADMIN },

  miJornada: { modulo: 'reparto', metodo: 'GET', ruta: '/mi-jornada', roles: REPARTO },
  iniciarJornada: { modulo: 'reparto', metodo: 'POST', ruta: '/mi-jornada', roles: REPARTO },
  finalizarJornada: { modulo: 'reparto', metodo: 'DELETE', ruta: '/mi-jornada', roles: REPARTO },
  iniciarRuta: { modulo: 'reparto', metodo: 'POST', ruta: '/mi-ruta', roles: REPARTO },
  actualizarParada: { modulo: 'reparto', metodo: 'PUT', ruta: '/mi-ruta/paradas/:id', roles: REPARTO, limite: '600kb' },
  registrarPosicion: { modulo: 'reparto', metodo: 'PUT', ruta: '/mi-posicion', roles: REPARTO },
  leerAlertas: { modulo: 'reparto', metodo: 'PUT', ruta: '/mis-alertas', roles: REPARTO },
  miHistorial: { modulo: 'reparto', metodo: 'GET', ruta: '/mi-historial', roles: REPARTO },

  verSeguimiento: { modulo: 'seguimiento', metodo: 'GET', ruta: '/seguimiento/:token', publica: true },
};
