import { useState } from 'react';
import { cambiosManuales, NOMBRE_ESTADO, RUTA } from '../../../nucleo/reglas.js';
import { api, enlacesPublicos, enlaceSeguimiento } from '../api.js';
import { Aviso, Campo, Confirmar, Dialogo, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { Totales } from '../componentes/Totales.jsx';
import { dia, dinero, fechaHora, hoy, ir, useAccion, useConsulta, useEnVivo } from '../utiles.js';

const ACCION = {
  en_preparacion: 'Iniciar preparación',
  listo: 'Marcar como listo',
  entregado: 'Marcar como entregado',
};

function Recorrido({ pedido }) {
  if (pedido.estado === 'cancelado') return <Aviso tipo="neutro">Este pedido fue cancelado y sus productos volvieron al inventario.</Aviso>;
  if (pedido.estado === 'fallido') return <Aviso>No se pudo entregar. {pedido.historial.at(-1).nota}. Reprográmalo o cancélalo.</Aviso>;
  const etapa = RUTA.indexOf(pedido.estado);
  return (
    <ol className="recorrido" aria-label="Avance del pedido">
      {RUTA.map((paso, i) => (
        <li key={paso} className={i <= etapa ? 'hecho' : ''} aria-current={i === etapa ? 'step' : undefined}>{NOMBRE_ESTADO[paso]}</li>
      ))}
    </ol>
  );
}

function Lineas({ items }) {
  return (
    <table>
      <thead><tr><th>Producto</th><th className="numero">Cantidad</th><th className="numero">Precio</th><th className="numero">IVA</th><th className="numero">Importe</th></tr></thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.productoId}>
            <td className="fuerte">{item.nombre}<small className="detalle">{[item.codigo, item.observacion].filter(Boolean).join('. ')}</small></td>
            <td className="numero" data-titulo="Cantidad">{item.cantidad}</td>
            <td className="numero" data-titulo="Precio">{dinero(item.precio)}</td>
            <td className="numero" data-titulo="IVA">{item.iva} %</td>
            <td className="numero" data-titulo="Importe">{dinero(item.cantidad * item.precio)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Enlace({ token }) {
  const [copiado, setCopiado] = useState(false);
  const url = enlaceSeguimiento(token);
  const copiar = () => navigator.clipboard.writeText(url).then(() => setCopiado(true), () => setCopiado(false));
  if (!enlacesPublicos()) {
    return (
      <section className="tarjeta">
        <h2>Seguimiento del cliente</h2>
        <p>Para que el cliente siga su pedido, conecta esta aplicación al servidor de tu empresa en Ajustes.</p>
      </section>
    );
  }
  return (
    <section className="tarjeta">
      <h2>Seguimiento del cliente</h2>
      <p>Este enlace abre el pedido sin contraseña. Vence una hora después de la entrega.</p>
      <div className="pie">
        <a className="boton" href={url} target="_blank" rel="noreferrer">Ver como cliente</a>
        <button type="button" onClick={copiar}>{copiado ? 'Copiado' : 'Copiar enlace'}</button>
      </div>
    </section>
  );
}

const NOMBRE_PRUEBA = { foto: 'Foto', firma: 'Firma', pin: 'Código del cliente', novedad: 'Foto' };

function Prueba({ prueba: { tipo, imagen, recibe, fecha, repartidor } }) {
  const novedad = tipo === 'novedad';
  return (
    <section className="tarjeta">
      <h2>{novedad ? 'Evidencia de no entrega' : 'Prueba de entrega'}</h2>
      {!novedad && <p>{NOMBRE_PRUEBA[tipo]}{recibe && `. Recibió ${recibe}`}</p>}
      <p><small>{fechaHora(fecha)}, {repartidor}</small></p>
      {imagen && <img className="prueba" src={imagen} alt={novedad ? 'Foto de la no entrega' : `${NOMBRE_PRUEBA[tipo]} de la entrega`} />}
    </section>
  );
}

function Pruebas({ id }) {
  const consulta = useConsulta('pruebaEntrega', { id });
  return consulta.datos?.map((p) => <Prueba key={p.id} prueba={p} />) ?? null;
}

function Reprogramar({ pedido, alCerrar, alGuardar }) {
  const guardar = useAccion(async (evento) => {
    await api('reprogramarPedido', { id: pedido.id, fechaEntrega: new FormData(evento.target).get('fechaEntrega') });
    alGuardar();
  });
  return (
    <Dialogo titulo={`Reprogramar ${pedido.numero}`} alCerrar={alCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(e); }}>
        <Campo etiqueta="Nuevo día de entrega" name="fechaEntrega" type="date" min={hoy()} defaultValue={hoy()} required />
        <Aviso>{guardar.error}</Aviso>
        <div className="pie">
          <button type="button" onClick={alCerrar}>Volver</button>
          <button className="principal" disabled={guardar.ocupado}>Reprogramar</button>
        </div>
      </form>
    </Dialogo>
  );
}

function Lateral({ pedido }) {
  const { cliente } = pedido;
  return (
    <aside>
      <section className="tarjeta">
        <h2>Entrega</h2>
        <p>{dia(pedido.fechaEntrega)}{pedido.prioridad && <strong>, prioritaria</strong>}</p>
        <p>{pedido.rutaId ? `En la ruta ${pedido.rutaId}` : 'Sin ruta asignada'}</p>
      </section>
      <section className="tarjeta">
        <h2>Cliente</h2>
        <p><strong>{cliente.nombre}</strong><br />{cliente.documento}</p>
        <p>{[cliente.direccion, cliente.barrio, cliente.ciudad].filter(Boolean).join(', ')}<br />{cliente.telefono}</p>
      </section>
      <Pruebas key={pedido.estado} id={pedido.id} />
      {pedido.seguimiento && !['entregado', 'cancelado'].includes(pedido.estado) && <Enlace token={pedido.seguimiento} />}
      <section className="tarjeta">
        <h2>Historial</h2>
        <ol className="historial">
          {pedido.historial.toReversed().map((h, i) => (
            <li key={pedido.historial.length - i}><strong>{NOMBRE_ESTADO[h.estado]}</strong><span>{fechaHora(h.fecha)}, {h.usuario}{h.nota && <small className="detalle">{h.nota}</small>}</span></li>
          ))}
        </ol>
      </section>
    </aside>
  );
}

function Contenido({ pedido, recargar }) {
  const [cancelando, setCancelando] = useState(false);
  const [reprogramando, setReprogramando] = useState(false);
  const cambiar = useAccion(async (estado) => {
    await api('cambiarEstado', { id: pedido.id, estado });
    setCancelando(false);
    recargar();
  });
  const opciones = cambiosManuales(pedido);
  const siguiente = opciones.find((e) => e !== 'cancelado');
  const reprogramable = !['en_ruta', 'entregado', 'cancelado'].includes(pedido.estado);
  return (
    <>
      <Encabezado titulo={pedido.numero}>
        {opciones.includes('cancelado') && <button type="button" className="tenue" onClick={() => setCancelando(true)}>Cancelar pedido</button>}
        {reprogramable && <button type="button" onClick={() => setReprogramando(true)}>Reprogramar</button>}
        {pedido.estado === 'pendiente' && <button type="button" onClick={() => ir(`pedidos/${pedido.id}/editar`)}>Editar</button>}
        {siguiente && <button type="button" className="principal" disabled={cambiar.ocupado} onClick={() => cambiar.ejecutar(siguiente)}>{ACCION[siguiente]}</button>}
      </Encabezado>
      {!cancelando && <Aviso>{cambiar.error}</Aviso>}
      <Recorrido pedido={pedido} />
      <div className="dos-columnas">
        <section>
          <Lineas items={pedido.items} />
          <Totales totales={pedido} descuentoPct={pedido.descuentoPct} />
          {pedido.notas && <p className="notas"><strong>Notas:</strong> {pedido.notas}</p>}
        </section>
        <Lateral pedido={pedido} />
      </div>
      {reprogramando && <Reprogramar pedido={pedido} alCerrar={() => setReprogramando(false)} alGuardar={() => { setReprogramando(false); recargar(); }} />}
      {cancelando && (
        <Confirmar
          titulo={`¿Cancelar ${pedido.numero}?`} detalle="Los productos volverán al inventario. Un pedido cancelado no se puede reactivar."
          accion="Cancelar pedido" ocupado={cambiar.ocupado} error={cambiar.error}
          alConfirmar={() => cambiar.ejecutar('cancelado')} alCerrar={() => setCancelando(false)}
        />
      )}
    </>
  );
}

export function DetallePedido({ id }) {
  const consulta = useConsulta('obtenerPedido', { id });
  useEnVivo(consulta.recargar);
  return (
    <>
      <a className="volver" href="#/pedidos">Volver a pedidos</a>
      <Resultado consulta={consulta}>{(pedido) => <Contenido pedido={pedido} recargar={consulta.recargar} />}</Resultado>
    </>
  );
}
