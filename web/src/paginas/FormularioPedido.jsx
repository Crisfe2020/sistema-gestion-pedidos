import { useState } from 'react';
import { calcularTotales } from '../../../nucleo/reglas.js';
import { api } from '../api.js';
import { Aviso, Campo, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { Totales } from '../componentes/Totales.jsx';
import { dinero, hoy, ir, useAccion, useConsulta } from '../utiles.js';

const aEntero = (texto) => Math.max(0, Math.trunc(Number(texto)) || 0);

function Linea({ producto, linea, cambiar, observar, quitar }) {
  return (
    <li>
      <div>
        <strong>{producto.nombre}</strong>
        <small>{dinero(producto.precio)}, IVA {producto.iva} %. Disponibles: {producto.existencias}</small>
      </div>
      <input
        type="number" inputMode="numeric" min="1" max={producto.existencias} required
        aria-label={`Cantidad de ${producto.nombre}`} value={linea.cantidad} onChange={(e) => cambiar(e.target.value)}
      />
      <span className="numero">{dinero(aEntero(linea.cantidad) * producto.precio)}</span>
      <button type="button" className="tenue" aria-label={`Quitar ${producto.nombre}`} onClick={quitar}>Quitar</button>
      <input
        className="observacion" maxLength="160" placeholder="Observación (opcional)" aria-label={`Observación de ${producto.nombre}`}
        value={linea.observacion} onChange={(e) => observar(e.target.value)}
      />
    </li>
  );
}

/** Existencias por producto, sumando lo que el pedido editado ya tiene reservado. */
function disponibles(productos, pedido) {
  const reservado = new Map(pedido?.items.map((i) => [i.productoId, i.cantidad]));
  return new Map(productos.map((p) => [p.id, { ...p, existencias: p.existencias + (reservado.get(p.id) ?? 0) }]));
}

const VACIO = { clienteId: '', items: [], descuentoPct: 0, notas: '', prioridad: false };

/** El cliente del pedido sigue disponible aunque se haya eliminado del catálogo. */
function opcionesDeCliente(clientes, pedido) {
  const opciones = clientes.map((c) => [c.id, c.nombre]);
  if (pedido && !clientes.some((c) => c.id === pedido.clienteId)) opciones.push([pedido.clienteId, pedido.cliente.nombre]);
  return [['', 'Elige un cliente'], ...opciones];
}

function Formulario({ clientes, productos, pedido }) {
  const inicial = pedido ?? VACIO;
  const catalogo = disponibles(productos, pedido);
  const [clienteId, setClienteId] = useState(inicial.clienteId);
  const [lineas, setLineas] = useState(inicial.items.filter((i) => catalogo.has(i.productoId)).map(({ productoId, cantidad, observacion }) => ({ productoId, cantidad, observacion })));
  const [descuento, setDescuento] = useState(inicial.descuentoPct);
  const [notas, setNotas] = useState(inicial.notas);
  const [entrega, setEntrega] = useState({ fechaEntrega: pedido?.fechaEntrega ?? hoy(), prioridad: inicial.prioridad });
  const elegidos = new Set(lineas.map((l) => l.productoId));
  const libres = [...catalogo.values()].filter((p) => !elegidos.has(p.id) && p.existencias > 0);
  const descuentoPct = Math.min(100, aEntero(descuento));
  const totales = calcularTotales(lineas.map((l) => ({ ...catalogo.get(l.productoId), cantidad: aEntero(l.cantidad) })), descuentoPct);

  const guardar = useAccion(async () => {
    const items = lineas.map((l) => ({ ...l, cantidad: Number(l.cantidad) }));
    const datos = { clienteId: Number(clienteId), items, descuentoPct: Number(descuento), notas, ...entrega };
    const guardado = await (pedido ? api('editarPedido', { ...datos, id: pedido.id }) : api('crearPedido', datos));
    ir(`pedidos/${guardado.id}`);
  });
  const cambiar = (productoId, cambio) => setLineas(lineas.map((l) => (l.productoId === productoId ? { ...l, ...cambio } : l)));

  return (
    <form onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(); }}>
      <Encabezado titulo={pedido ? `Editar ${pedido.numero}` : 'Nuevo pedido'} />
      <div className="dos-columnas">
        <section className="tarjeta">
          <Campo etiqueta="Cliente" required value={clienteId} onChange={(e) => setClienteId(e.target.value)} opciones={opcionesDeCliente(clientes, pedido)} />
          <Campo
            etiqueta="Agregar producto" value="" onChange={(e) => setLineas([...lineas, { productoId: Number(e.target.value), cantidad: 1, observacion: '' }])}
            opciones={[['', 'Elige un producto'], ...libres.map((p) => [p.id, `${p.nombre} (${p.existencias} disponibles)`])]}
          />
          {lineas.length === 0 && <p className="vacio">Agrega los productos que lleva el pedido.</p>}
          <ul className="lineas">
            {lineas.map((l) => (
              <Linea
                key={l.productoId} producto={catalogo.get(l.productoId)} linea={l}
                cambiar={(cantidad) => cambiar(l.productoId, { cantidad })}
                observar={(observacion) => cambiar(l.productoId, { observacion })}
                quitar={() => setLineas(lineas.filter((x) => x !== l))}
              />
            ))}
          </ul>
        </section>
        <aside className="tarjeta">
          <Campo etiqueta="Día de entrega" type="date" required min={pedido ? undefined : hoy()} value={entrega.fechaEntrega} onChange={(e) => setEntrega({ ...entrega, fechaEntrega: e.target.value })} />
          <label className="casilla">
            <input type="checkbox" checked={entrega.prioridad} onChange={(e) => setEntrega({ ...entrega, prioridad: e.target.checked })} />
            Entrega prioritaria
          </label>
          <Campo etiqueta="Descuento (%)" type="number" inputMode="numeric" min="0" max="100" required value={descuento} onChange={(e) => setDescuento(e.target.value)} />
          <Campo etiqueta="Notas" maxLength="300" value={notas} onChange={(e) => setNotas(e.target.value)} />
          <Totales totales={totales} descuentoPct={descuentoPct} />
          <Aviso>{guardar.error}</Aviso>
          <div className="pie">
            <button type="button" onClick={() => ir(pedido ? `pedidos/${pedido.id}` : 'pedidos')}>Volver</button>
            <button className="principal" disabled={guardar.ocupado || lineas.length === 0}>{pedido ? 'Guardar cambios' : 'Crear pedido'}</button>
          </div>
        </aside>
      </div>
    </form>
  );
}

function ConCatalogos({ pedido }) {
  const clientes = useConsulta('listarClientes');
  const productos = useConsulta('listarProductos');
  return (
    <Resultado consulta={clientes}>
      {(listaClientes) => (
        <Resultado consulta={productos}>
          {(listaProductos) => <Formulario clientes={listaClientes} productos={listaProductos} pedido={pedido} />}
        </Resultado>
      )}
    </Resultado>
  );
}

function EditarPedido({ id }) {
  const consulta = useConsulta('obtenerPedido', { id });
  return <Resultado consulta={consulta}>{(pedido) => <ConCatalogos pedido={pedido} />}</Resultado>;
}

export const FormularioPedido = ({ id }) => (id ? <EditarPedido id={id} /> : <ConCatalogos />);
