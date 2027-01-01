import { useState } from 'react';
import { api } from '../api.js';
import { Aviso, Campo, Confirmar, Dialogo, Resultado } from '../componentes/basicos.jsx';
import { Mapa } from '../componentes/Mapa.jsx';
import { cantidad, duracion, kilometros, useAccion, useConsulta, useEnVivo } from '../utiles.js';

const abierta = (p) => ['pendiente', 'en_camino'].includes(p.estado);
const ESTADO_RUTA = { planificada: 'Por salir', en_curso: 'En curso', finalizada: 'Finalizada' };
const ESTADO_PARADA = { pendiente: '', en_camino: 'En reparto', entregada: 'Entregada', fallida: 'Novedad' };

/** Puntos numerados de una ruta, para el mapa. */
export const puntosDeRuta = (paradas) =>
  paradas.map((p, i) => ({ lat: p.cliente.lat, lng: p.cliente.lng, tipo: `parada ${p.estado ?? 'pendiente'}`, etiqueta: String(i + 1), texto: `${i + 1}. ${p.cliente.nombre} (${p.numero})` }));

function Planificar({ fecha, repartidores, alTerminar, alCerrar }) {
  const [resultado, setResultado] = useState(null);
  const planificar = useAccion(async (formulario) => {
    const datos = new FormData(formulario);
    const asignaciones = datos.getAll('repartidor').map((id) => ({ repartidorId: Number(id), vehiculo: datos.get(`vehiculo-${id}`) }));
    const { rutas, sinUbicacion } = await api('planificarRutas', { fecha, asignaciones });
    alTerminar();
    if (sinUbicacion.length) setResultado({ rutas: rutas.length, sinUbicacion });
    else alCerrar();
  });
  if (resultado) {
    return (
      <Dialogo titulo="Rutas creadas" alCerrar={alCerrar}>
        <p>Se crearon {cantidad(resultado.rutas, 'ruta')}. Estos pedidos quedaron por fuera porque su cliente no tiene ubicación en el mapa: {resultado.sinUbicacion.join(', ')}.</p>
        <div className="pie"><button type="button" className="principal" onClick={alCerrar}>Entendido</button></div>
      </Dialogo>
    );
  }
  return (
    <Dialogo titulo="Planificar rutas" alCerrar={alCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); planificar.ejecutar(e.target); }}>
        <p>Los pedidos sin ruta se reparten entre quienes elijas y cada recorrido se ordena para tardar lo menos posible.</p>
        <ul className="eleccion">
          {repartidores.map((r) => (
            <li key={r.id}>
              <label className="casilla"><input type="checkbox" name="repartidor" value={r.id} defaultChecked />{r.nombre}</label>
              <input name={`vehiculo-${r.id}`} maxLength={40} placeholder="Vehículo o placa" aria-label={`Vehículo de ${r.nombre}`} />
            </li>
          ))}
        </ul>
        {repartidores.length === 0 && <Aviso>Crea primero un usuario con rol Repartidor.</Aviso>}
        <Aviso>{planificar.error}</Aviso>
        <div className="pie">
          <button type="button" onClick={alCerrar}>Volver</button>
          <button className="principal" disabled={planificar.ocupado}>{planificar.ocupado ? 'Calculando…' : 'Crear rutas'}</button>
        </div>
      </form>
    </Dialogo>
  );
}

function RutaManual({ fecha, repartidores, libres, alTerminar, alCerrar }) {
  const crear = useAccion(async (formulario) => {
    const datos = new FormData(formulario);
    await api('crearRuta', {
      fecha, optimizar: true, repartidorId: Number(datos.get('repartidorId')), vehiculo: datos.get('vehiculo'), pedidoIds: datos.getAll('pedido').map(Number),
    });
    alTerminar();
    alCerrar();
  });
  return (
    <Dialogo titulo="Ruta manual" alCerrar={alCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); crear.ejecutar(e.target); }}>
        <div className="rejilla">
          <Campo etiqueta="Repartidor" name="repartidorId" required opciones={repartidores.map((r) => [r.id, r.nombre])} />
          <Campo etiqueta="Vehículo o placa" name="vehiculo" maxLength={40} />
        </div>
        <ul className="eleccion">
          {libres.map((p) => <li key={p.id}><label className="casilla"><input type="checkbox" name="pedido" value={p.id} />{p.numero}, {p.cliente.nombre}</label></li>)}
        </ul>
        <Aviso>{crear.error}</Aviso>
        <div className="pie">
          <button type="button" onClick={alCerrar}>Volver</button>
          <button className="principal" disabled={crear.ocupado}>Crear ruta</button>
        </div>
      </form>
    </Dialogo>
  );
}

function Parada({ parada, orden, ultima, editable, mover, quitar }) {
  return (
    <li>
      <span className="orden">{orden}</span>
      <div>
        <strong>{parada.cliente.nombre}</strong>{parada.prioridad && <strong className="sello">Prioritario</strong>}
        <small className="detalle">{parada.numero}. {parada.cliente.direccion}</small>
        <small className="detalle">{ESTADO_PARADA[parada.estado] || (parada.llegadaMin !== undefined && `Llega a los ${duracion(parada.llegadaMin)} de salir`)}</small>
      </div>
      {editable && abierta(parada) && (
        <div className="mover">
          <button type="button" aria-label={`Subir ${parada.numero}`} disabled={orden === 1} onClick={() => mover(-1)}>↑</button>
          <button type="button" aria-label={`Bajar ${parada.numero}`} disabled={ultima} onClick={() => mover(1)}>↓</button>
          <button type="button" className="tenue" aria-label={`Quitar ${parada.numero} de la ruta`} onClick={quitar}>Quitar</button>
        </div>
      )}
    </li>
  );
}

function Edicion({ ruta, repartidores, borrador, setBorrador, libres, alTerminar }) {
  const [borrando, setBorrando] = useState(false);
  const guardar = useAccion(async () => {
    await api('editarRuta', { id: ruta.id, repartidorId: borrador.repartidorId, vehiculo: borrador.vehiculo, pedidoIds: borrador.paradas.filter(abierta).map((p) => p.pedidoId) });
    alTerminar();
  });
  const optimizar = useAccion(async () => {
    await api('optimizarRuta', { id: ruta.id });
    alTerminar();
  });
  const eliminar = useAccion(async () => {
    await api('eliminarRuta', { id: ruta.id });
    alTerminar();
  });
  const agregar = (id) => {
    const { numero, prioridad, cliente } = libres.find((p) => p.id === id);
    setBorrador({ ...borrador, paradas: [...borrador.paradas, { pedidoId: id, numero, prioridad, cliente, estado: 'pendiente' }] });
  };
  const usados = new Set(borrador.paradas.map((p) => p.pedidoId));
  const admisibles = libres.filter((p) => !usados.has(p.id) && p.cliente.lat !== null && (ruta.estado === 'planificada' || p.estado === 'listo'));
  const cambiada = JSON.stringify(borrador) !== JSON.stringify(borradorDe(ruta));
  return (
    <>
      <div className="rejilla">
        <Campo
          etiqueta="Repartidor" disabled={ruta.estado === 'en_curso'} value={borrador.repartidorId}
          onChange={(e) => setBorrador({ ...borrador, repartidorId: Number(e.target.value) })} opciones={repartidores.map((r) => [r.id, r.nombre])}
        />
        <Campo etiqueta="Vehículo" maxLength={40} value={borrador.vehiculo} onChange={(e) => setBorrador({ ...borrador, vehiculo: e.target.value })} />
        <Campo etiqueta="Agregar parada" value="" onChange={(e) => agregar(Number(e.target.value))} opciones={[['', 'Elige un pedido'], ...admisibles.map((p) => [p.id, `${p.numero}, ${p.cliente.nombre}`])]} />
      </div>
      <Aviso>{guardar.error || optimizar.error}</Aviso>
      <div className="pie">
        {ruta.estado === 'planificada' && <button type="button" className="tenue" onClick={() => setBorrando(true)}>Eliminar ruta</button>}
        <button type="button" disabled={cambiada || optimizar.ocupado} onClick={() => optimizar.ejecutar()}>Optimizar orden</button>
        <button type="button" className="principal" disabled={!cambiada || guardar.ocupado} onClick={() => guardar.ejecutar()}>Guardar cambios</button>
      </div>
      {borrando && (
        <Confirmar
          titulo={`¿Eliminar la ruta ${ruta.id}?`} detalle="Sus pedidos vuelven a quedar sin ruta." accion="Eliminar" ocupado={eliminar.ocupado} error={eliminar.error}
          alConfirmar={() => eliminar.ejecutar()} alCerrar={() => setBorrando(false)}
        />
      )}
    </>
  );
}

const borradorDe = ({ repartidorId, vehiculo, paradas }) => ({ repartidorId, vehiculo, paradas });

function Ruta({ ruta, deposito, admin, ...edicion }) {
  const [borrador, setBorrador] = useState(() => borradorDe(ruta));
  const editable = admin && ruta.estado !== 'finalizada';
  const { paradas } = borrador;
  const cerradas = paradas.filter((p) => !abierta(p)).length;
  const mover = (i, paso) => {
    const orden = paradas.toSpliced(i, 1).toSpliced(i + paso, 0, paradas[i]);
    setBorrador({ ...borrador, paradas: orden });
  };
  const recorrido = [deposito, ...paradas.map((p) => p.cliente)];
  return (
    <section className="tarjeta ruta" aria-label={`Ruta ${ruta.id}`}>
      <h2>Ruta {ruta.id}: {ruta.repartidor} {ruta.vehiculo && <span className="placa">{ruta.vehiculo}</span>} <span className={`sello ${ruta.estado}`}>{ESTADO_RUTA[ruta.estado]}</span></h2>
      <p>
        {cantidad(paradas.length, 'parada')}, {kilometros(ruta.distanciaKm)}, {duracion(ruta.duracionMin)}.{' '}
        <small>{ruta.fuente === 'calles' ? 'Calculado por calles.' : 'Tiempo estimado según distancia y hora del día.'}</small>
      </p>
      <div className="dos-columnas">
        <ol className="paradas">
          {paradas.map((p, i) => (
            <Parada
              key={p.pedidoId} parada={p} orden={i + 1} ultima={i === paradas.length - 1} editable={editable && !(i === cerradas && paradas.length === 1)}
              mover={(paso) => i + paso >= cerradas && mover(i, paso)} quitar={() => setBorrador({ ...borrador, paradas: paradas.toSpliced(i, 1) })}
            />
          ))}
        </ol>
        <Mapa nombre={`Mapa de la ruta ${ruta.id}`} puntos={[{ ...deposito, tipo: 'bodega', etiqueta: 'B', texto: 'Bodega' }, ...puntosDeRuta(paradas)]} lineas={[recorrido]} />
      </div>
      {editable && <Edicion ruta={ruta} borrador={borrador} setBorrador={setBorrador} {...edicion} />}
    </section>
  );
}

function Listado({ rutas, dia, configuracion, fecha, admin, recargar }) {
  const [dialogo, setDialogo] = useState(null);
  const libres = dia.pedidos.filter((p) => !p.rutaId && ['pendiente', 'en_preparacion', 'listo'].includes(p.estado));
  const deposito = { lat: configuracion.lat, lng: configuracion.lng };
  const comunes = { repartidores: configuracion.repartidores, alTerminar: recargar };
  const cerrar = () => setDialogo(null);
  return (
    <>
      <div className="encabezado">
        <p>{libres.length ? `${cantidad(libres.length, 'pedido')} sin ruta.` : 'Todos los pedidos por entregar tienen ruta.'}</p>
        {admin && libres.length > 0 && (
          <div className="acciones">
            <button type="button" onClick={() => setDialogo('manual')}>Ruta manual</button>
            <button type="button" className="principal" onClick={() => setDialogo('planificar')}>Planificar rutas</button>
          </div>
        )}
      </div>
      {rutas.length === 0 && <p className="vacio">Todavía no hay rutas para este día.</p>}
      {rutas.map((r) => <Ruta key={`${r.id}-${JSON.stringify(borradorDe(r))}`} ruta={r} deposito={deposito} admin={admin} libres={libres} {...comunes} />)}
      {dialogo === 'planificar' && <Planificar fecha={fecha} {...comunes} alCerrar={cerrar} />}
      {dialogo === 'manual' && <RutaManual fecha={fecha} libres={libres.filter((p) => p.cliente.lat !== null)} {...comunes} alCerrar={cerrar} />}
    </>
  );
}

export function Rutas({ fecha, admin }) {
  const rutas = useConsulta('listarRutas', { fecha });
  const dia = useConsulta('pedidosDelDia', { fecha });
  const configuracion = useConsulta('obtenerConfiguracion');
  const { recargar: recargarRutas } = rutas;
  const { recargar: recargarDia } = dia;
  const [recargar] = useState(() => () => {
    recargarRutas();
    recargarDia();
  });
  useEnVivo(recargar);
  return (
    <Resultado consulta={configuracion}>
      {(c) => (
        <Resultado consulta={dia}>
          {(d) => <Resultado consulta={rutas}>{(r) => <Listado rutas={r} dia={d} configuracion={c} fecha={fecha} admin={admin} recargar={recargar} />}</Resultado>}
        </Resultado>
      )}
    </Resultado>
  );
}
