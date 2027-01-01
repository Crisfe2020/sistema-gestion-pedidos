import { useState } from 'react';
import { numeroWhatsApp } from '../../../nucleo/direcciones.js';
import { api } from '../api.js';
import { useJornada } from '../cola.js';
import { Aviso, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { Entregar, Novedad } from '../componentes/Entrega.jsx';
import { Mapa } from '../componentes/Mapa.jsx';
import { abrirAjustes, esNativo } from '../nativo.js';
import { useGps } from '../gps.js';
import { cantidad, dia, duracion, horaCorta, kilometros, useAccion, useConsulta } from '../utiles.js';
import { puntosDeRuta } from './Rutas.jsx';

const abierta = (p) => ['pendiente', 'en_camino'].includes(p.estado);
const CERRADA = { entregada: 'Entregado', fallida: 'No entregado' };

function Resumen({ resumen }) {
  const { total, entregadas, fallidas, pendientes, minutosRestantes } = resumen;
  return (
    <section className="tarjeta resumen" aria-label="Resumen de la jornada">
      <progress max={Math.max(total, 1)} value={entregadas + fallidas} aria-label="Progreso de la ruta" />
      <dl>
        <div><dt>Asignados</dt><dd>{total}</dd></div>
        <div><dt>Entregados</dt><dd>{entregadas}</dd></div>
        <div><dt>Pendientes</dt><dd>{pendientes}</dd></div>
        <div><dt>Novedades</dt><dd>{fallidas}</dd></div>
      </dl>
      {pendientes > 0 && minutosRestantes > 0 && <p>Terminas en unos <strong>{duracion(minutosRestantes)}</strong></p>}
    </section>
  );
}

function destinoDe({ lat, lng, direccion, ciudad }) {
  const punto = lat === null ? encodeURIComponent(`${direccion}, ${ciudad}, Colombia`) : `${lat},${lng}`;
  return {
    maps: `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${punto}`,
    waze: lat === null ? `https://waze.com/ul?q=${punto}&navigate=yes` : `https://waze.com/ul?ll=${punto}&navigate=yes`,
  };
}

function Contacto({ cliente }) {
  const { maps, waze } = destinoDe(cliente);
  const whatsapp = numeroWhatsApp(cliente.telefono);
  const externo = { className: 'boton', target: '_blank', rel: 'noreferrer' };
  return (
    <div className="contacto">
      <a {...externo} href={maps}>Google Maps</a>
      <a {...externo} href={waze}>Waze</a>
      {cliente.telefono && <a className="boton" href={`tel:${cliente.telefono.replace(/[^\d+]/g, '')}`}>Llamar</a>}
      {whatsapp && <a {...externo} href={`https://wa.me/${whatsapp}`}>WhatsApp</a>}
    </div>
  );
}

function ParadaCerrada({ parada, orden }) {
  return (
    <li className="tarjeta parada cerrada">
      <strong><span className="orden">{orden}</span> {parada.cliente.nombre}</strong>
      <span className={parada.estado === 'fallida' ? 'bajo' : 'entregada-hoy'}>{CERRADA[parada.estado]}{parada.porEnviar && ', por enviar'}</span>
    </li>
  );
}

function Productos({ parada, abiertos }) {
  return (
    <details open={abiertos}>
      <summary>{parada.numero}: {cantidad(parada.items.length, 'producto')}</summary>
      <ul className="productos">
        {parada.items.map((i) => <li key={i.codigo + i.nombre}><strong>{i.cantidad}</strong><span>{i.nombre}{i.observacion && <small className="detalle">{i.observacion}</small>}</span></li>)}
      </ul>
      {parada.notas && <p>{parada.notas}</p>}
    </details>
  );
}

function Acciones({ parada, actual, cambiar }) {
  const [dialogo, setDialogo] = useState(null);
  const enReparto = parada.estado === 'en_camino';
  const cerrar = () => setDialogo(null);
  const guardar = (datos) => {
    cambiar(datos);
    cerrar();
  };
  return (
    <div className="cierre">
      <div className="pasos" role="group" aria-label={`Estado de ${parada.numero}`}>
        <span className="paso hecho">Enviado</span>
        {enReparto
          ? <span className="paso hecho" aria-current="step">En reparto</span>
          : <button type="button" className={actual ? 'principal' : ''} onClick={() => cambiar({ id: parada.pedidoId, estado: 'en_camino' })}>En reparto</button>}
        <button type="button" className={enReparto ? 'principal' : ''} onClick={() => setDialogo('entregar')}>Entregado</button>
      </div>
      <button type="button" onClick={() => setDialogo('novedad')}>No entregado</button>
      {dialogo === 'entregar' && <Entregar parada={parada} alGuardar={guardar} alCerrar={cerrar} />}
      {dialogo === 'novedad' && <Novedad parada={parada} alGuardar={guardar} alCerrar={cerrar} />}
    </div>
  );
}

function Parada({ parada, orden, actual, enCurso, cambiar }) {
  const { cliente } = parada;
  if (!abierta(parada)) return <ParadaCerrada parada={parada} orden={orden} />;
  return (
    <li className={`tarjeta parada ${actual ? 'actual' : ''}`} aria-label={`Parada ${orden}, ${cliente.nombre}`}>
      <div className="cabeza">
        <h2><span className="orden">{orden}</span> {cliente.nombre}</h2>
        {parada.prioridad && <strong className="sello">Prioritario</strong>}
        {parada.minutos && <span>{duracion(parada.minutos)}</span>}
      </div>
      <p>{[cliente.direccion, cliente.barrio].filter(Boolean).join(', ')}{cliente.referencia && <small className="detalle">{cliente.referencia}</small>}</p>
      <Contacto cliente={cliente} />
      <Productos parada={parada} abiertos={actual} />
      {enCurso && <Acciones parada={parada} actual={actual} cambiar={cambiar} />}
    </li>
  );
}

function Alertas({ alertas, alLeer }) {
  if (!alertas.length) return null;
  return (
    <section className="alertas" role="alert">
      <ul>{alertas.map((a) => <li key={a.id}><strong>{a.mensaje}</strong> <small>{horaCorta(a.fecha)}</small></li>)}</ul>
      <button type="button" onClick={alLeer}>Entendido</button>
    </section>
  );
}

function Turno({ jornada, accion }) {
  const { activa, desde, ruta } = jornada;
  const boton = (texto, operacion, clase = 'principal') => (
    <button type="button" className={clase} disabled={accion.ocupado} onClick={() => accion.ejecutar(operacion)}>{texto}</button>
  );
  if (!activa) {
    return (
      <>
        <p className="linea">Estás fuera de línea</p>
        {boton('Ponerme en línea', 'iniciarJornada')}
        <small>Mientras estés en línea la empresa y tus clientes verán tu ubicación{esNativo && ', también con la pantalla bloqueada'}.</small>
      </>
    );
  }
  const enRuta = ruta?.estado === 'en_curso';
  return (
    <>
      <p className="linea activa" role="status">{enRuta ? 'En línea y en ruta' : 'En línea'}<small>Desde las {horaCorta(desde)}</small></p>
      {ruta?.estado === 'planificada' && boton(`Marcar ${cantidad(ruta.paradas.length, 'pedido')} como ${ruta.paradas.length === 1 ? 'enviado' : 'enviados'}`, 'iniciarRuta')}
      {!enRuta && boton('Desconectarme', 'finalizarJornada', '')}
    </>
  );
}

function AvisoGps({ texto }) {
  if (!texto) return null;
  return (
    <>
      <Aviso tipo="neutro">{texto}</Aviso>
      {esNativo && <button type="button" onClick={abrirAjustes}>Abrir ajustes del teléfono</button>}
    </>
  );
}

function Conexion({ error, porEnviar }) {
  if (error) return <Aviso>{error.estado === 503 ? 'Sin conexión. Sigue trabajando: tus cambios se guardan en este dispositivo.' : error.message}</Aviso>;
  return porEnviar > 0 ? <Aviso tipo="neutro">Enviando {cantidad(porEnviar, 'cambio')}…</Aviso> : null;
}

function Hoja({ jornada: { ruta, resumen }, cambiar }) {
  if (!ruta) return <p className="vacio">{resumen.total ? 'Terminaste tus entregas de hoy.' : 'Todavía no tienes una ruta. Te avisaremos aquí cuando la asignen.'}</p>;
  const siguiente = ruta.paradas.find((p) => p.estado === 'en_camino') ?? ruta.paradas.find(abierta);
  return (
    <ol className="hoja">
      {ruta.paradas.map((p, i) => <Parada key={p.pedidoId} parada={p} orden={i + 1} actual={p === siguiente} enCurso={ruta.estado === 'en_curso'} cambiar={cambiar} />)}
    </ol>
  );
}

/** Google Maps admite hasta nueve paradas intermedias en un enlace. */
function rutaEnMaps(paradas) {
  const puntos = paradas.slice(0, 10).map((p) => `${p.cliente.lat},${p.cliente.lng}`);
  const intermedias = encodeURIComponent(puntos.slice(0, -1).join('|'));
  return `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${puntos.at(-1)}${intermedias && `&waypoints=${intermedias}`}`;
}

/** Recorrido del día: las paradas conservan su número y la línea une solo las que faltan. */
function MapaRuta({ ruta, deposito, posicion }) {
  const paradas = ruta?.paradas ?? [];
  const faltan = paradas.filter((p) => abierta(p) && p.cliente.lat !== null);
  if (!faltan.length) return null;
  const puntos = puntosDeRuta(paradas).filter((p) => p.lat !== null);
  if (deposito) puntos.unshift({ ...deposito, tipo: 'bodega', etiqueta: 'B', texto: deposito.empresa });
  if (posicion) puntos.push({ ...posicion, tipo: 'repartidor', etiqueta: 'Tú', texto: 'Tu ubicación' });
  const salida = posicion ?? deposito;
  return (
    <section className="tarjeta recorrido-dia" aria-label="Tu ruta">
      <h2>Tu ruta</h2>
      <Mapa nombre="Mapa de tu ruta" puntos={puntos} lineas={[[salida, ...faltan.map((p) => p.cliente)].filter(Boolean)]} />
      <small>La línea muestra el orden de las paradas. Para ir calle por calle, abre la ruta en Google Maps.</small>
      <a className="boton principal" href={rutaEnMaps(faltan)} target="_blank" rel="noreferrer">Navegar la ruta completa</a>
    </section>
  );
}

export function Jornada({ usuario }) {
  const { jornada, porEnviar, error, rechazo, recargar, cambiar } = useJornada(usuario.id);
  const { aviso, posicion } = useGps(Boolean(jornada?.activa));
  const turno = useAccion(async (operacion) => {
    await api(operacion);
    await recargar();
  });
  const leer = useAccion(async () => {
    await api('leerAlertas');
    await recargar();
  });
  if (!jornada) return error ? <Aviso>{error.message}</Aviso> : <p className="vacio" role="status">Cargando…</p>;
  return (
    <div className="reparto">
      <Encabezado titulo={`Hola, ${usuario.nombre.split(' ')[0]}`} />
      <Conexion error={error} porEnviar={porEnviar} />
      <Aviso>{rechazo && `Un cambio no se aceptó. ${rechazo}`}</Aviso>
      <Alertas alertas={jornada.alertas} alLeer={() => leer.ejecutar()} />
      <Aviso>{turno.error || leer.error}</Aviso>
      <AvisoGps texto={aviso} />
      <Turno jornada={jornada} accion={turno} />
      <Resumen resumen={jornada.resumen} />
      <MapaRuta ruta={jornada.ruta} deposito={jornada.deposito} posicion={posicion} />
      <Hoja jornada={jornada} cambiar={cambiar} />
    </div>
  );
}

export function Historial() {
  const consulta = useConsulta('miHistorial');
  return (
    <div className="reparto">
      <Encabezado titulo="Mi historial" />
      <Resultado consulta={consulta} vacio={(l) => l.length === 0 && 'Aquí verás tus rutas terminadas.'}>
        {(rutas) => (
          <ul className="hoja">
            {rutas.map((r) => (
              <li key={r.id} className="tarjeta">
                <h2>{dia(r.fecha)}</h2>
                <p>{r.entregadas} de {cantidad(r.total, 'entrega')}{r.fallidas > 0 && `, ${cantidad(r.fallidas, 'novedad', 'novedades')}`}</p>
                <p><small>De {horaCorta(r.inicio)} a {horaCorta(r.fin)}, {kilometros(r.distanciaKm)}</small></p>
              </li>
            ))}
          </ul>
        )}
      </Resultado>
    </div>
  );
}
