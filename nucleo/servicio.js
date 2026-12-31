import { ErrorDominio } from './errores.js';
import { OPERACIONES } from './operaciones.js';
import * as reglas from './reglas.js';
import { CLAVE_SENUELO, cifrarClave, huella, nuevoToken, verificarClave } from './seguridad.js';

const DURACION_SESION = 8 * 60 * 60 * 1000;
const MAX_FALLOS = 5;
const BLOQUEO = 60 * 1000;
const POR_PAGINA = 20;
const DIA = 24 * 60 * 60 * 1000;

/** Día calendario en Colombia, que usa UTC-5 todo el año. */
const diaDe = (fecha) => new Date(new Date(fecha).getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10);
const normalizar = (valor) => String(valor ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const publico = ({ clave: _clave, ...usuario }) => usuario;

/** Casos de uso del sistema, independientes de la interfaz y de la base de datos. */
export class ServicioPedidos {
  #almacen;
  #ahora;
  #fallos = new Map();

  constructor(almacen, { ahora = () => new Date() } = {}) {
    this.#almacen = almacen;
    this.#ahora = ahora;
  }

  /** Punto de entrada único: valida sesión y rol antes de cada operación. */
  async ejecutar(nombre, datos = {}, token = '') {
    const operacion = Object.hasOwn(OPERACIONES, nombre) ? OPERACIONES[nombre] : null;
    if (!operacion) throw new ErrorDominio('Operación desconocida.', 404);
    const usuario = operacion.publica ? null : await this.#autenticar(token);
    if (operacion.rol && usuario.rol !== operacion.rol) {
      throw new ErrorDominio('Tu rol no permite hacer esto.', 403);
    }
    return this[nombre](datos, usuario, token);
  }

  /* ---------- Sesión ---------- */

  async #autenticar(token) {
    const sesion = token ? this.#almacen.obtener('sesiones', await huella(token)) : null;
    if (!sesion || sesion.expira < this.#ahora().toISOString()) {
      throw new ErrorDominio('Tu sesión terminó. Inicia sesión de nuevo.', 401);
    }
    const usuario = this.#almacen.obtener('usuarios', sesion.usuarioId);
    if (!usuario?.activo) throw new ErrorDominio('Tu cuenta está desactivada.', 401);
    return usuario;
  }

  async iniciarSesion(datos) {
    const correo = reglas.correo(datos.correo);
    const ahora = this.#ahora().getTime();
    this.#revisarBloqueo(correo, ahora);
    const usuario = this.#almacen.buscar('usuarios', 'correo', correo);
    // Se verifica siempre una clave para que el tiempo no revele qué correos existen.
    const coincide = await verificarClave(String(datos.clave ?? ''), usuario?.clave ?? CLAVE_SENUELO);
    if (!coincide || !usuario?.activo) {
      this.#registrarFallo(correo, ahora);
      throw new ErrorDominio('El correo o la contraseña no coinciden.', 401);
    }
    this.#fallos.delete(correo);
    this.#borrarSesiones((sesion) => sesion.expira < new Date(ahora).toISOString());
    const token = nuevoToken();
    this.#almacen.guardar('sesiones', {
      id: await huella(token),
      usuarioId: usuario.id,
      expira: new Date(ahora + DURACION_SESION).toISOString(),
    });
    return { token, usuario: publico(usuario) };
  }

  #revisarBloqueo(correo, ahora) {
    const registro = this.#fallos.get(correo);
    if (registro && registro.cuenta >= MAX_FALLOS && registro.hasta > ahora) {
      throw new ErrorDominio('Demasiados intentos. Espera un minuto y vuelve a probar.', 429);
    }
  }

  #registrarFallo(correo, ahora) {
    for (const [clave, registro] of this.#fallos) if (registro.hasta <= ahora) this.#fallos.delete(clave);
    const cuenta = (this.#fallos.get(correo)?.cuenta ?? 0) + 1;
    this.#fallos.set(correo, { cuenta, hasta: ahora + BLOQUEO });
  }

  #borrarSesiones(condicion) {
    for (const sesion of this.#almacen.listar('sesiones')) {
      if (condicion(sesion)) this.#almacen.eliminar('sesiones', sesion.id);
    }
  }

  sesionActual(_datos, usuario) {
    return publico(usuario);
  }

  async cerrarSesion(_datos, _usuario, token) {
    this.#almacen.eliminar('sesiones', await huella(token));
    return { ok: true };
  }

  async cambiarClave({ actual, nueva }, usuario, token) {
    if (!(await verificarClave(String(actual ?? ''), usuario.clave))) {
      throw new ErrorDominio('La contraseña actual no es correcta.');
    }
    const clave = await cifrarClave(reglas.clave(nueva));
    const vigente = await huella(token);
    this.#almacen.transaccion(() => {
      this.#almacen.guardar('usuarios', { ...this.#exigir('usuarios', usuario.id), clave });
      this.#borrarSesiones((sesion) => sesion.usuarioId === usuario.id && sesion.id !== vigente);
    });
    return { ok: true };
  }

  /* ---------- Clientes ---------- */

  listarClientes({ texto = '' } = {}) {
    return this.#activos('clientes', texto, ['nombre', 'documento', 'telefono', 'ciudad']);
  }

  crearCliente(datos) {
    return this.#guardarCliente({ activo: true }, datos);
  }

  editarCliente(datos) {
    return this.#guardarCliente(this.#exigirActivo('clientes', datos.id), datos);
  }

  #guardarCliente(base, datos) {
    const cliente = {
      ...base,
      nombre: reglas.texto(datos.nombre, 'el nombre del cliente'),
      documento: reglas.texto(datos.documento, 'el documento', { max: 20 }),
      correo: datos.correo ? reglas.correo(datos.correo) : '',
      telefono: reglas.textoOpcional(datos.telefono, 'El teléfono', 20),
      direccion: reglas.textoOpcional(datos.direccion, 'La dirección', 160),
      ciudad: reglas.textoOpcional(datos.ciudad, 'La ciudad', 60),
    };
    this.#exigirUnico('clientes', 'documento', cliente, 'Ya existe un cliente con ese documento.');
    return this.#almacen.guardar('clientes', cliente);
  }

  eliminarCliente({ id }) {
    return this.#desactivar('clientes', id);
  }

  /* ---------- Productos ---------- */

  listarProductos({ texto = '' } = {}) {
    return this.#activos('productos', texto, ['nombre', 'codigo']);
  }

  crearProducto(datos) {
    return this.#guardarProducto({ activo: true }, datos);
  }

  editarProducto(datos) {
    return this.#guardarProducto(this.#exigirActivo('productos', datos.id), datos);
  }

  #guardarProducto(base, datos) {
    const producto = {
      ...base,
      codigo: reglas.texto(datos.codigo, 'el código', { max: 20 }).toUpperCase(),
      nombre: reglas.texto(datos.nombre, 'el nombre del producto'),
      precio: reglas.entero(datos.precio, 'El precio', { min: 1 }),
      iva: reglas.unoDe(Number(datos.iva), reglas.TASAS_IVA, 'La tasa de IVA'),
      existencias: reglas.entero(datos.existencias, 'Las existencias'),
      minimo: reglas.entero(datos.minimo ?? 0, 'El mínimo'),
    };
    this.#exigirUnico('productos', 'codigo', producto, 'Ya existe un producto con ese código.');
    return this.#almacen.guardar('productos', producto);
  }

  eliminarProducto({ id }) {
    return this.#desactivar('productos', id);
  }

  /* ---------- Pedidos ---------- */

  listarPedidos({ estado = '', texto = '', pagina = 1 } = {}) {
    const actual = reglas.entero(pagina, 'La página', { min: 1 });
    const buscado = normalizar(texto);
    const clientes = this.#nombresDeClientes();
    const filtrados = this.#almacen
      .listar('pedidos')
      .map((pedido) => ({ ...pedido, cliente: clientes.get(pedido.clienteId) }))
      .filter((p) => (!estado || p.estado === estado) && (!buscado || normalizar(`${p.numero} ${p.cliente}`).includes(buscado)))
      .sort((a, b) => b.id - a.id);
    const inicio = (actual - 1) * POR_PAGINA;
    return {
      pedidos: filtrados.slice(inicio, inicio + POR_PAGINA),
      total: filtrados.length,
      pagina: actual,
      paginas: Math.max(1, Math.ceil(filtrados.length / POR_PAGINA)),
    };
  }

  obtenerPedido({ id }) {
    return this.#completar(this.#exigir('pedidos', id));
  }

  crearPedido(datos, usuario) {
    return this.#almacen.transaccion(() => {
      const fecha = this.#ahora().toISOString();
      const guardado = this.#almacen.guardar('pedidos', {
        ...this.#armarPedido(datos),
        numero: '',
        estado: 'pendiente',
        creado: fecha,
        historial: [{ estado: 'pendiente', fecha, usuario: usuario.nombre, nota: '' }],
      });
      guardado.numero = `PED-${String(guardado.id).padStart(5, '0')}`;
      return this.#completar(this.#almacen.guardar('pedidos', guardado));
    });
  }

  editarPedido(datos) {
    return this.#almacen.transaccion(() => {
      const pedido = this.#exigir('pedidos', datos.id);
      if (pedido.estado !== 'pendiente') {
        throw new ErrorDominio('Solo se pueden editar pedidos pendientes.', 409);
      }
      this.#moverExistencias(pedido.items, 1);
      return this.#completar(this.#almacen.guardar('pedidos', { ...pedido, ...this.#armarPedido(datos, pedido) }));
    });
  }

  cambiarEstado({ id, estado, nota }, usuario) {
    return this.#almacen.transaccion(() => {
      const pedido = this.#exigir('pedidos', id);
      if (!reglas.puedeCambiar(pedido.estado, estado)) {
        const destino = reglas.NOMBRE_ESTADO[estado] ?? 'un estado desconocido';
        throw new ErrorDominio(`Un pedido en «${reglas.NOMBRE_ESTADO[pedido.estado]}» no puede pasar a «${destino}».`, 409);
      }
      if (estado === 'cancelado') this.#moverExistencias(pedido.items, 1);
      const cambio = {
        estado,
        fecha: this.#ahora().toISOString(),
        usuario: usuario.nombre,
        nota: reglas.textoOpcional(nota, 'La nota'),
      };
      return this.#completar(
        this.#almacen.guardar('pedidos', { ...pedido, estado, historial: [...pedido.historial, cambio] }),
      );
    });
  }

  /** Valida, toma los precios vigentes y descuenta existencias. */
  #armarPedido(datos, previo) {
    const cliente = this.#exigir('clientes', datos.clienteId);
    if (!cliente.activo && cliente.id !== previo?.clienteId) throw new ErrorDominio('Ese cliente ya no está activo.');
    if (!Array.isArray(datos.items) || datos.items.length === 0) {
      throw new ErrorDominio('Agrega al menos un producto al pedido.');
    }
    if (datos.items.length > 100) throw new ErrorDominio('Un pedido admite máximo 100 productos.');
    const items = datos.items.map((item) => this.#armarItem(item));
    if (new Set(items.map((i) => i.productoId)).size !== items.length) {
      throw new ErrorDominio('Hay un producto repetido. Suma las cantidades en una sola línea.');
    }
    this.#moverExistencias(items, -1);
    const descuentoPct = reglas.entero(datos.descuentoPct ?? 0, 'El descuento', { max: 100 });
    return {
      clienteId: cliente.id,
      items,
      descuentoPct,
      notas: reglas.textoOpcional(datos.notas, 'Las notas'),
      ...reglas.calcularTotales(items, descuentoPct),
    };
  }

  #armarItem({ productoId, cantidad }) {
    const producto = this.#exigirActivo('productos', productoId);
    return {
      productoId: producto.id,
      nombre: producto.nombre,
      precio: producto.precio,
      iva: producto.iva,
      cantidad: reglas.entero(cantidad, `La cantidad de ${producto.nombre}`, { min: 1, max: 100_000 }),
    };
  }

  #moverExistencias(items, signo) {
    for (const { productoId, cantidad } of items) {
      const producto = this.#exigir('productos', productoId);
      const existencias = producto.existencias + signo * cantidad;
      if (existencias < 0) {
        throw new ErrorDominio(`Solo quedan ${producto.existencias} unidades de ${producto.nombre}.`, 409);
      }
      this.#almacen.guardar('productos', { ...producto, existencias });
    }
  }

  #completar(pedido) {
    return { ...pedido, cliente: this.#almacen.obtener('clientes', pedido.clienteId) };
  }

  /* ---------- Resumen ---------- */

  resumen() {
    const pedidos = this.#almacen.listar('pedidos');
    const ahora = this.#ahora();
    const mes = diaDe(ahora).slice(0, 7);
    const porEstado = Object.fromEntries(Object.keys(reglas.NOMBRE_ESTADO).map((estado) => [estado, 0]));
    const dias = Array.from({ length: 7 }, (_, i) => ({ dia: diaDe(ahora.getTime() - (6 - i) * DIA), total: 0 }));
    const porDia = new Map(dias.map((d) => [d.dia, d]));
    let ventasMes = 0;
    let pedidosMes = 0;
    for (const pedido of pedidos) {
      porEstado[pedido.estado] += 1;
      if (pedido.estado === 'cancelado') continue;
      const dia = diaDe(pedido.creado);
      if (porDia.has(dia)) porDia.get(dia).total += pedido.total;
      if (dia.startsWith(mes)) {
        ventasMes += pedido.total;
        pedidosMes += 1;
      }
    }
    return {
      porEstado,
      ventasMes,
      pedidosMes,
      dias,
      existenciasBajas: this.listarProductos().filter((p) => p.existencias <= p.minimo),
      recientes: this.listarPedidos().pedidos.slice(0, 5),
    };
  }

  /* ---------- Usuarios ---------- */

  listarUsuarios() {
    return this.#almacen.listar('usuarios').map(publico);
  }

  async crearUsuario(datos) {
    const usuario = {
      nombre: reglas.texto(datos.nombre, 'el nombre'),
      correo: reglas.correo(datos.correo),
      rol: reglas.unoDe(datos.rol, reglas.ROLES, 'El rol'),
      activo: true,
      clave: await cifrarClave(reglas.clave(datos.clave)),
    };
    this.#exigirUnico('usuarios', 'correo', usuario, 'Ya existe un usuario con ese correo.');
    return publico(this.#almacen.guardar('usuarios', usuario));
  }

  editarUsuario(datos, quien) {
    const usuario = this.#exigir('usuarios', datos.id);
    const cambios = {
      ...usuario,
      nombre: reglas.texto(datos.nombre, 'el nombre'),
      rol: reglas.unoDe(datos.rol, reglas.ROLES, 'El rol'),
      activo: datos.activo === true,
    };
    if (usuario.id === quien.id && (!cambios.activo || cambios.rol !== 'admin')) {
      throw new ErrorDominio('No puedes desactivar ni quitarle permisos a tu propia cuenta.');
    }
    return publico(this.#almacen.guardar('usuarios', cambios));
  }

  /* ---------- Utilidades ---------- */

  #exigir(coleccion, id) {
    const fila = this.#almacen.obtener(coleccion, reglas.entero(id, 'El identificador', { min: 1 }));
    if (!fila) throw new ErrorDominio('No encontramos ese registro.', 404);
    return fila;
  }

  #exigirActivo(coleccion, id) {
    const fila = this.#exigir(coleccion, id);
    if (!fila.activo) throw new ErrorDominio('Ese registro fue eliminado.', 404);
    return fila;
  }

  #exigirUnico(coleccion, campo, fila, mensaje) {
    const otra = this.#almacen.buscar(coleccion, campo, fila[campo]);
    if (otra && otra.id !== fila.id) throw new ErrorDominio(mensaje, 409);
  }

  /** Borrado lógico: los pedidos anteriores conservan sus referencias. */
  #desactivar(coleccion, id) {
    this.#almacen.guardar(coleccion, { ...this.#exigirActivo(coleccion, id), activo: false });
    return { ok: true };
  }

  #activos(coleccion, texto, campos) {
    const buscado = normalizar(texto);
    return this.#almacen
      .listar(coleccion)
      .filter((fila) => fila.activo && normalizar(campos.map((c) => fila[c]).join(' ')).includes(buscado))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
  }

  #nombresDeClientes() {
    return new Map(this.#almacen.listar('clientes').map((c) => [c.id, c.nombre]));
  }
}
