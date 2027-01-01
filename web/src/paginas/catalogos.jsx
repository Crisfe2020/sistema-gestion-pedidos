import { TASAS_IVA } from '../../../nucleo/reglas.js';
import { Catalogo } from '../componentes/Catalogo.jsx';
import { Reponer } from '../componentes/Reponer.jsx';
import { Ubicacion } from '../componentes/Ubicacion.jsx';
import { dinero } from '../utiles.js';

const NOMBRE_ROL = { admin: 'Administrador', vendedor: 'Vendedor', repartidor: 'Repartidor' };

export function Clientes({ usuario }) {
  return (
    <Catalogo
      titulo="Clientes" singular="cliente" extra={Ubicacion} puedeEditar puedeEliminar={usuario.rol === 'admin'}
      operaciones={{ listar: 'listarClientes', crear: 'crearCliente', editar: 'editarCliente', eliminar: 'eliminarCliente' }}
      columnas={[
        { titulo: 'Cliente', clase: 'fuerte', valor: (c) => c.nombre },
        { titulo: 'Documento', valor: (c) => c.documento },
        { titulo: 'Teléfono', valor: (c) => c.telefono || '—' },
        { titulo: 'Dirección', valor: (c) => [c.direccion, c.barrio, c.ciudad].filter(Boolean).join(', ') || '—' },
        { titulo: 'En el mapa', valor: (c) => (c.lat === null ? <strong className="bajo">Falta</strong> : 'Sí') },
      ]}
      campos={[
        { name: 'nombre', etiqueta: 'Nombre', required: true, maxLength: 120 },
        { name: 'documento', etiqueta: 'NIT o cédula', required: true, maxLength: 20 },
        { name: 'correo', etiqueta: 'Correo', type: 'email' },
        { name: 'telefono', etiqueta: 'Teléfono', type: 'tel', maxLength: 20 },
        { name: 'direccion', etiqueta: 'Dirección', maxLength: 160 },
        { name: 'barrio', etiqueta: 'Barrio', maxLength: 60 },
        { name: 'ciudad', etiqueta: 'Ciudad', maxLength: 60 },
        { name: 'referencia', etiqueta: 'Referencia para llegar', maxLength: 160 },
      ]}
    />
  );
}

export function Productos({ usuario }) {
  const admin = usuario.rol === 'admin';
  const numero = { type: 'number', inputMode: 'numeric', required: true, step: 1 };
  return (
    <Catalogo
      titulo="Productos" singular="producto" accion={Reponer} puedeEditar={admin} puedeEliminar={admin}
      operaciones={{ listar: 'listarProductos', crear: 'crearProducto', editar: 'editarProducto', eliminar: 'eliminarProducto' }}
      columnas={[
        { titulo: 'Producto', clase: 'fuerte', valor: (p) => p.nombre },
        { titulo: 'Código', valor: (p) => p.codigo },
        { titulo: 'Precio', clase: 'numero', valor: (p) => dinero(p.precio) },
        { titulo: 'IVA', clase: 'numero', valor: (p) => `${p.iva} %` },
        {
          titulo: 'Existencias', clase: 'numero',
          valor: (p) => (p.existencias <= p.minimo ? <strong className="bajo">{p.existencias}, por reponer</strong> : p.existencias),
        },
      ]}
      campos={[
        { name: 'nombre', etiqueta: 'Nombre', required: true, maxLength: 120 },
        { name: 'codigo', etiqueta: 'Código', required: true, maxLength: 20 },
        { name: 'precio', etiqueta: 'Precio sin IVA (COP)', ...numero, min: 1 },
        { name: 'iva', etiqueta: 'IVA', opciones: TASAS_IVA.map((t) => [t, `${t} %`]), defaultValue: 19 },
        { name: 'existencias', etiqueta: 'Existencias', ...numero, min: 0 },
        { name: 'minimo', etiqueta: 'Avisar al llegar a', ...numero, min: 0, defaultValue: 0 },
      ]}
    />
  );
}

export function Usuarios() {
  return (
    <Catalogo
      titulo="Usuarios" singular="usuario" puedeEditar buscable={false}
      operaciones={{ listar: 'listarUsuarios', crear: 'crearUsuario', editar: 'editarUsuario' }}
      columnas={[
        { titulo: 'Nombre', clase: 'fuerte', valor: (u) => u.nombre },
        { titulo: 'Correo', valor: (u) => u.correo },
        { titulo: 'Rol', valor: (u) => NOMBRE_ROL[u.rol] },
        { titulo: 'Acceso', valor: (u) => (u.activo ? 'Activo' : 'Desactivado') },
      ]}
      campos={[
        { name: 'nombre', etiqueta: 'Nombre', required: true, maxLength: 120 },
        { name: 'correo', etiqueta: 'Correo', type: 'email', required: true, solo: 'crear' },
        { name: 'clave', etiqueta: 'Contraseña', type: 'password', autoComplete: 'new-password', required: true, minLength: 8, ayuda: 'Mínimo 8 caracteres, con letras y números.', solo: 'crear' },
        { name: 'rol', etiqueta: 'Rol', opciones: Object.entries(NOMBRE_ROL), defaultValue: 'vendedor' },
        { name: 'activo', etiqueta: 'Acceso', opciones: [['true', 'Activo'], ['false', 'Desactivado']], solo: 'editar' },
      ]}
    />
  );
}
