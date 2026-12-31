import { useState } from 'react';
import { numeroWhatsApp } from '../../../nucleo/direcciones.js';
import { api } from '../api.js';
import { useJornada } from '../cola.js';
import { Aviso, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { Entregar, Novedad } from '../componentes/Entrega.jsx';
import { abrirAjustes, esNativo } from '../nativo.js';
import { useGps } from '../gps.js';
import { cantidad, dia, duracion, horaCorta, kilometros, useAccion, useConsulta } from '../utiles.js';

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
      <strong>{orden}. {parada.cliente.nombre}</strong>
      <span className={parada.estado === 'fallida' ? 'bajo' : ''}>{CERRADA[parada.estado]}{parada.porEnviar && ', por enviar'}</span>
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
  const cerrar = () => setDialogo(null);
  const guardar = (datos) => {
    cambiar(datos);
    cerrar();
  };
  return (
    <div className="cierre">
      {parada.estado === 'pendiente'
        ? <button type="button" className={actual ? 'principal' : ''} onClick={() => cambiar({ id: parada.pedidoId, estado: 'en_camino' })}>Voy en camino</button>
        : <button type="button" className="principal" onClick={() => setDialogo('entregar')}>Entregar</button>}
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
        <h2>{orden}. {cliente.nombre}</h2>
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
  const { activa, ruta } = jornada;
  const boton = (texto, operacion, clase = 'principal') => (
    <button type="button" className={clase} disabled={accion.ocupado} onClick={() => accion.ejecutar(operacion)}>{texto}</button>
  );
  if (!activa) {
    return (
      <>
        {boton('Iniciar jornada', 'iniciarJornada')}
        {esNativo && <small>Desde que inicies y hasta que finalices la jornada compartirás tu ubicación, también con la pantalla bloqueada.</small>}
      </>
    );
  }
  if (ruta?.estado === 'planificada') return boton(`Salir con ${cantidad(ruta.paradas.length, 'pedido')}`, 'iniciarRuta');
  return ruta?.estado === 'en_curso' ? null : boton('Finalizar jornada', 'finalizarJornada', '');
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

export function Jornada({ usuario }) {
  const { jornada, porEnviar, error, rechazo, recargar, cambiar } = useJornada(usuario.id);
  const avisoGps = useGps(Boolean(jornada?.activa));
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
      <AvisoGps texto={avisoGps} />
      <Resumen resumen={jornada.resumen} />
      <Turno jornada={jornada} accion={turno} />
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
