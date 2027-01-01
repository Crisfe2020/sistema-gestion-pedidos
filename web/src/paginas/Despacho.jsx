import { useState } from 'react';
import { cambiosManuales, NOMBRE_ESTADO } from '../../../nucleo/reglas.js';
import { api } from '../api.js';
import { Avance, Aviso, Campo, Encabezado, Pestanas, Resultado } from '../componentes/basicos.jsx';
import { cantidad, hoy, ir, useAccion, useConsulta, useEnVivo } from '../utiles.js';
import { Rutas } from './Rutas.jsx';

const VISTAS = [['pedidos', 'Pedidos del día'], ['carga', 'Lista de carga'], ['rutas', 'Rutas']];
const FILTROS = ['pendiente', 'en_preparacion', 'listo', 'en_ruta', 'entregado', 'fallido'];
const ACCION = { en_preparacion: 'Preparar', listo: 'Marcar listo' };

function Fila({ pedido, avanzar, ocupado }) {
  const siguiente = cambiosManuales(pedido).find((e) => ACCION[e]);
  return (
    <li className="tarjeta pedido-dia">
      <div className="cabeza">
        <a href={`#/pedidos/${pedido.id}`}>{pedido.numero}</a>
        {pedido.prioridad && <strong className="sello">Prioritario</strong>}
        <Avance estado={pedido.estado} />
      </div>
      <p><strong>{pedido.cliente.nombre}</strong><br />{[pedido.cliente.direccion, pedido.cliente.barrio].filter(Boolean).join(', ')}</p>
      <ul className="productos">
        {pedido.items.map((i) => (
          <li key={i.productoId}>
            <strong>{i.cantidad}</strong>
            <span>{i.nombre} <small>{i.codigo}{i.observacion && `. ${i.observacion}`}</small></span>
          </li>
        ))}
      </ul>
      {pedido.notas && <p><small>{pedido.notas}</small></p>}
      <div className="pie">
        <small>{pedido.rutaId ? `Ruta ${pedido.rutaId}` : 'Sin ruta'}</small>
        {siguiente && <button type="button" disabled={ocupado} aria-label={`${ACCION[siguiente]} ${pedido.numero}`} onClick={() => avanzar(pedido.id, siguiente)}>{ACCION[siguiente]}</button>}
      </div>
    </li>
  );
}

function Atrasados({ pedidos }) {
  if (!pedidos.length) return null;
  return (
    <Aviso>
      {cantidad(pedidos.length, 'pedido')} de días anteriores sin entregar: {pedidos.slice(0, 8).map((p) => <a key={p.id} href={`#/pedidos/${p.id}`}>{p.numero} </a>)}
      Ábrelos para reprogramarlos.
    </Aviso>
  );
}

function PedidosDelDia({ fecha }) {
  const [estado, setEstado] = useState('');
  const consulta = useConsulta('pedidosDelDia', { fecha, estado });
  useEnVivo(consulta.recargar);
  const avanzar = useAccion(async (id, nuevo) => {
    await api('cambiarEstado', { id, estado: nuevo });
    consulta.recargar();
  });
  const cuenta = consulta.datos?.porEstado ?? {};
  const opciones = [['', 'Todos'], ...FILTROS.map((e) => [e, `${NOMBRE_ESTADO[e]} (${cuenta[e] ?? 0})`])];
  return (
    <>
      <Pestanas nombre="Filtrar por estado" opciones={opciones} actual={estado} alElegir={setEstado} />
      <Aviso>{avanzar.error}</Aviso>
      <Resultado consulta={consulta}>
        {({ pedidos, atrasados }) => (
          <>
            <Atrasados pedidos={atrasados} />
            {pedidos.length === 0 && <p className="vacio">No hay pedidos para este día con ese estado.</p>}
            <ul className="tablero">
              {pedidos.map((p) => <Fila key={p.id} pedido={p} avanzar={avanzar.ejecutar} ocupado={avanzar.ocupado} />)}
            </ul>
          </>
        )}
      </Resultado>
    </>
  );
}

function Carga({ fecha }) {
  const consulta = useConsulta('cargaDelDia', { fecha });
  useEnVivo(consulta.recargar);
  return (
    <Resultado consulta={consulta} vacio={(grupos) => grupos.length === 0 && 'No hay pedidos por cargar este día.'}>
      {(grupos) => (
        <>
          <div className="pie sin-impresion"><button type="button" onClick={() => window.print()}>Imprimir</button></div>
          {grupos.map((g) => (
            <section key={g.titulo} className="carga">
              <h2>{g.titulo} {g.vehiculo && <span className="placa">{g.vehiculo}</span>} <small>{cantidad(g.pedidos, 'pedido')}</small></h2>
              <table>
                <thead><tr><th>Producto</th><th>Código</th><th className="numero">Cantidad</th><th className="numero">Pedidos</th><th>Observaciones</th></tr></thead>
                <tbody>
                  {g.productos.map((p) => (
                    <tr key={p.productoId}>
                      <td className="fuerte">{p.nombre}</td>
                      <td data-titulo="Código">{p.codigo}</td>
                      <td className="numero" data-titulo="Cantidad"><strong>{p.cantidad}</strong></td>
                      <td className="numero" data-titulo="Pedidos">{p.pedidos}</td>
                      <td data-titulo="Observaciones">{p.observaciones.join('; ') || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          ))}
        </>
      )}
    </Resultado>
  );
}

export function Despacho({ vista, usuario }) {
  const [fecha, setFecha] = useState(hoy);
  return (
    <>
      <Encabezado titulo="Despacho">
        <Campo etiqueta="Día de entrega" type="date" required value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
      </Encabezado>
      <Pestanas nombre="Vista" opciones={VISTAS} actual={vista} alElegir={(v) => ir(`despacho/${v}`)} />
      {vista === 'carga' && <Carga fecha={fecha} />}
      {vista === 'rutas' && <Rutas fecha={fecha} admin={usuario.rol === 'admin'} />}
      {vista === 'pedidos' && <PedidosDelDia fecha={fecha} />}
    </>
  );
}
