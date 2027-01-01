import { Avance, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { Reponer } from '../componentes/Reponer.jsx';
import { dinero, ir, useConsulta } from '../utiles.js';

const fechaBreve = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short' });
const diaSemana = new Intl.DateTimeFormat('es-CO', { weekday: 'short', timeZone: 'UTC' });

function Ventas({ resumen: { dias, ventasMes, pedidosMes } }) {
  const maximo = Math.max(1, ...dias.map((d) => d.total));
  return (
    <section className="ventas">
      <div className="mes">
        <h2>Ventas del mes</h2>
        <p className="cifra">{dinero(ventasMes)}</p>
        <p>{pedidosMes} {pedidosMes === 1 ? 'pedido' : 'pedidos'}, sin contar cancelados</p>
      </div>
      <div>
        <h2>Últimos 7 días</h2>
        <ol className="barras">
          {dias.map(({ dia, total }) => (
            <li key={dia}>
              <span className="valor">{total ? dinero(total) : ''}</span>
              <i className={total ? '' : 'vacia'} style={{ height: `${(total / maximo) * 100}%` }} />
              <span>{diaSemana.format(new Date(dia))}</span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Flujo({ porEstado }) {
  return (
    <ul className="flujo" aria-label="Pedidos por estado">
      {Object.entries(porEstado).map(([estado, cuantos]) => (
        <li key={estado} className={cuantos ? '' : 'nada'}>
          <a href={`#/pedidos/estado/${estado}`}><strong>{cuantos}</strong> <Avance estado={estado} /></a>
        </li>
      ))}
    </ul>
  );
}

function Contenido({ resumen, admin, recargar }) {
  return (
    <div className="panel">
      <Ventas resumen={resumen} />
      <Flujo porEstado={resumen.porEstado} />
      <section className="tarjeta">
        <h2>Pedidos recientes</h2>
        {resumen.recientes.length === 0 && <p>Todavía no hay pedidos.</p>}
        <ul className="lista recientes">
          {resumen.recientes.map((p) => (
            <li key={p.id}>
              <a href={`#/pedidos/${p.id}`}>{p.numero}</a>
              <span>{p.cliente}</span>
              <Avance estado={p.estado} />
              <span className="fecha">{fechaBreve.format(new Date(p.creado))}</span>
              <strong>{dinero(p.total)}</strong>
            </li>
          ))}
        </ul>
      </section>
      <section className="tarjeta">
        <h2>Por reponer</h2>
        {resumen.existenciasBajas.length === 0 && <p>Todos los productos tienen existencias suficientes.</p>}
        <ul className="lista">
          {resumen.existenciasBajas.map((p) => (
            <li key={p.id}>
              <span>{p.nombre}<small className="detalle bajo">Quedan {p.existencias}. Mínimo {p.minimo}</small></span>
              {admin && <Reponer producto={p} alTerminar={recargar} />}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export function Panel({ usuario }) {
  const consulta = useConsulta('resumen');
  return (
    <>
      <Encabezado titulo="Panel">
        <button type="button" className="principal" onClick={() => ir('pedidos/nuevo')}>Nuevo pedido</button>
      </Encabezado>
      <Resultado consulta={consulta}>{(resumen) => <Contenido resumen={resumen} admin={usuario.rol === 'admin'} recargar={consulta.recargar} />}</Resultado>
    </>
  );
}
