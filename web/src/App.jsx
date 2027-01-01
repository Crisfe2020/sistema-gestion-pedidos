import { useEffect, useState } from 'react';
import { api, haySesion, olvidarSesion, recuperarUsuario } from './api.js';
import { olvidarJornada } from './cola.js';
import { Ajustes } from './paginas/Ajustes.jsx';
import { Clientes, Productos, Usuarios } from './paginas/catalogos.jsx';
import { Despacho } from './paginas/Despacho.jsx';
import { DetallePedido } from './paginas/DetallePedido.jsx';
import { FormularioPedido } from './paginas/FormularioPedido.jsx';
import { Ingreso } from './paginas/Ingreso.jsx';
import { Historial, Jornada } from './paginas/Jornada.jsx';
import { Monitoreo } from './paginas/Monitoreo.jsx';
import { Panel } from './paginas/Panel.jsx';
import { Pedidos } from './paginas/Pedidos.jsx';
import { Seguimiento } from './paginas/Seguimiento.jsx';
import { useRuta } from './utiles.js';

const SECCIONES_REPARTO = [
  { ruta: 'jornada', nombre: 'Jornada', icono: 'M3 6h11v10H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4' },
  { ruta: 'historial', nombre: 'Historial', icono: 'M12 21a9 9 0 1 0-9-9M3 7v5h5M12 7v5l3 2' },
  { ruta: 'ajustes', nombre: 'Ajustes', icono: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' },
];

const SECCIONES = [
  { ruta: 'panel', nombre: 'Panel', icono: 'M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z' },
  { ruta: 'pedidos', nombre: 'Pedidos', icono: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6' },
  { ruta: 'despacho', nombre: 'Despacho', icono: 'M3 6h11v10H3zM14 10h4l3 3v3h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4' },
  { ruta: 'monitoreo', nombre: 'Monitoreo', icono: 'M12 21c4-4 7-7.500 7-11a7 7 0 1 0-14 0c0 3.500 3 7 7 11M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4' },
  { ruta: 'clientes', nombre: 'Clientes', icono: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4 21c0-4 4-6 8-6s8 2 8 6' },
  { ruta: 'productos', nombre: 'Productos', icono: 'm12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9' },
  { ruta: 'usuarios', nombre: 'Usuarios', icono: 'M12 3 5 6v5c0 5 3 8 7 10 4-2 7-5 7-10V6zM9 12l2 2 4-4', rol: 'admin' },
  { ruta: 'ajustes', nombre: 'Ajustes', icono: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4' },
];

function PaginaPedidos({ partes: [primera, segunda] }) {
  if (primera === 'nuevo') return <FormularioPedido />;
  if (primera === 'estado') return <Pedidos estado={segunda ?? ''} />;
  if (primera && segunda === 'editar') return <FormularioPedido key={primera} id={primera} />;
  if (primera) return <DetallePedido key={primera} id={primera} />;
  return <Pedidos estado="" />;
}

function PaginaReparto({ seccion, ...props }) {
  if (seccion === 'historial') return <Historial />;
  if (seccion === 'ajustes') return <Ajustes {...props} />;
  return <Jornada usuario={props.usuario} />;
}

function Pagina({ seccion, partes, ...props }) {
  switch (seccion) {
    case 'pedidos': return <PaginaPedidos partes={partes} />;
    case 'despacho': return <Despacho vista={partes[0] ?? 'pedidos'} {...props} />;
    case 'monitoreo': return <Monitoreo />;
    case 'clientes': return <Clientes {...props} />;
    case 'productos': return <Productos {...props} />;
    case 'usuarios': return props.usuario.rol === 'admin' ? <Usuarios /> : <Panel {...props} />;
    case 'ajustes': return <Ajustes {...props} />;
    default: return <Panel {...props} />;
  }
}

function Menu({ seccion, usuario }) {
  const secciones = usuario.rol === 'repartidor' ? SECCIONES_REPARTO : SECCIONES;
  const actual = secciones.some((s) => s.ruta === seccion) ? seccion : secciones[0].ruta;
  return (
    <nav className="menu" aria-label="Principal">
      <p className="marca"><img src="./icono.svg" alt="" width="32" height="32" />Gestión de Pedidos</p>
      {secciones.filter((s) => !s.rol || s.rol === usuario.rol).map(({ ruta, nombre, icono }) => (
        <a key={ruta} href={`#/${ruta}`} aria-current={actual === ruta ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={icono} /></svg>
          {nombre}
        </a>
      ))}
    </nav>
  );
}

function Oficina() {
  const [usuario, setUsuario] = useState(null);
  const [cargando, setCargando] = useState(haySesion);
  const [seccion = 'panel', ...partes] = useRuta();

  useEffect(() => {
    const salir = () => setUsuario(null);
    window.addEventListener('sesion-terminada', salir);
    if (haySesion()) recuperarUsuario().then(setUsuario, salir).finally(() => setCargando(false));
    return () => window.removeEventListener('sesion-terminada', salir);
  }, []);

  async function salir() {
    // Aunque el servidor no responda, la sesión se olvida en este dispositivo.
    await api('cerrarSesion').catch(() => {});
    olvidarSesion();
    olvidarJornada();
    window.location.hash = ''; // quien entre después empieza en su inicio
    setUsuario(null);
  }

  if (cargando) return <p className="vacio" role="status">Cargando…</p>;
  if (!usuario) return <Ingreso alEntrar={setUsuario} />;
  const Contenido = usuario.rol === 'repartidor' ? PaginaReparto : Pagina;
  return (
    <div className="marco">
      <Menu seccion={seccion} usuario={usuario} />
      <main><Contenido seccion={seccion} partes={partes} usuario={usuario} salir={salir} /></main>
    </div>
  );
}

export function App() {
  const [seccion, token] = useRuta();
  // El enlace del cliente no carga sesión ni menú de la empresa.
  return seccion === 'seguimiento' && token ? <Seguimiento token={token} /> : <Oficina />;
}
