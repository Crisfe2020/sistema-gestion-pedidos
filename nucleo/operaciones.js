/**
 * Contrato único del sistema. El servidor crea sus rutas con esta tabla, el
 * cliente HTTP sus llamadas, y el modo local ejecuta el mismo método del servicio.
 */
export const OPERACIONES = {
  iniciarSesion: { metodo: 'POST', ruta: '/sesion', publica: true },
  sesionActual: { metodo: 'GET', ruta: '/sesion' },
  cerrarSesion: { metodo: 'DELETE', ruta: '/sesion' },
  cambiarClave: { metodo: 'PUT', ruta: '/sesion/clave' },

  resumen: { metodo: 'GET', ruta: '/resumen' },

  listarClientes: { metodo: 'GET', ruta: '/clientes' },
  crearCliente: { metodo: 'POST', ruta: '/clientes' },
  editarCliente: { metodo: 'PUT', ruta: '/clientes/:id' },
  eliminarCliente: { metodo: 'DELETE', ruta: '/clientes/:id', rol: 'admin' },

  listarProductos: { metodo: 'GET', ruta: '/productos' },
  crearProducto: { metodo: 'POST', ruta: '/productos', rol: 'admin' },
  editarProducto: { metodo: 'PUT', ruta: '/productos/:id', rol: 'admin' },
  eliminarProducto: { metodo: 'DELETE', ruta: '/productos/:id', rol: 'admin' },

  listarPedidos: { metodo: 'GET', ruta: '/pedidos' },
  obtenerPedido: { metodo: 'GET', ruta: '/pedidos/:id' },
  crearPedido: { metodo: 'POST', ruta: '/pedidos' },
  editarPedido: { metodo: 'PUT', ruta: '/pedidos/:id' },
  cambiarEstado: { metodo: 'POST', ruta: '/pedidos/:id/estado' },

  listarUsuarios: { metodo: 'GET', ruta: '/usuarios', rol: 'admin' },
  crearUsuario: { metodo: 'POST', ruta: '/usuarios', rol: 'admin' },
  editarUsuario: { metodo: 'PUT', ruta: '/usuarios/:id', rol: 'admin' },
};
