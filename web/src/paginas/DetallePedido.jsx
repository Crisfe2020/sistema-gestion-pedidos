import { useState } from 'react';
import { NOMBRE_ESTADO, RUTA, TRANSICIONES } from '../../../nucleo/reglas.js';
import { api } from '../api.js';
import { Aviso, Confirmar, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { Totales } from '../componentes/Totales.jsx';
import { dinero, fechaHora, ir, useAccion, useConsulta } from '../utiles.js';

const ACCION = {
  confirmado: 'Confirmar pedido',
  en_preparacion: 'Iniciar preparación',
  enviado: 'Marcar como enviado',
  entregado: 'Marcar como entregado',
};

function Recorrido({ pedido }) {
  if (pedido.estado === 'cancelado') return <Aviso tipo="neutro">Este pedido fue cancelado y sus productos volvieron al inventario.</Aviso>;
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
            <td className="fuerte">{item.nombre}</td>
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

function Lateral({ pedido }) {
  const { cliente } = pedido;
  return (
    <aside>
      <section className="tarjeta">
        <h2>Cliente</h2>
        <p><strong>{cliente.nombre}</strong><br />{cliente.documento}</p>
        <p>{[cliente.direccion, cliente.ciudad].filter(Boolean).join(', ')}<br />{cliente.telefono}</p>
      </section>
      <section className="tarjeta">
        <h2>Historial</h2>
        <ol className="historial">
          {pedido.historial.toReversed().map((h) => (
            <li key={h.estado}><strong>{NOMBRE_ESTADO[h.estado]}</strong><span>{fechaHora(h.fecha)}, {h.usuario}</span></li>
          ))}
        </ol>
      </section>
    </aside>
  );
}

function Contenido({ pedido, recargar }) {
  const [cancelando, setCancelando] = useState(false);
  const cambiar = useAccion(async (estado) => {
    await api('cambiarEstado', { id: pedido.id, estado });
    setCancelando(false);
    recargar();
  });
  const opciones = TRANSICIONES[pedido.estado];
  const siguiente = opciones.find((e) => e !== 'cancelado');
  return (
    <>
      <Encabezado titulo={pedido.numero}>
        {opciones.includes('cancelado') && <button type="button" className="tenue" onClick={() => setCancelando(true)}>Cancelar pedido</button>}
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
  return (
    <>
      <a className="volver" href="#/pedidos">Volver a pedidos</a>
      <Resultado consulta={consulta}>{(pedido) => <Contenido pedido={pedido} recargar={consulta.recargar} />}</Resultado>
    </>
  );
}
