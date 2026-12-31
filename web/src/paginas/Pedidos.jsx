import { useState } from 'react';
import { NOMBRE_ESTADO } from '../../../nucleo/reglas.js';
import { Avance, Encabezado, Resultado } from '../componentes/basicos.jsx';
import { dia, dinero, ir, useConsulta, useRetraso } from '../utiles.js';

const FILTROS = [['', 'Todos'], ...Object.entries(NOMBRE_ESTADO)];

function Paginas({ pagina, paginas, total, cambiar }) {
  return (
    <nav className="paginas" aria-label="Páginas">
      <span>{total} {total === 1 ? 'pedido' : 'pedidos'}</span>
      {paginas > 1 && (
        <>
          <button type="button" disabled={pagina === 1} onClick={() => cambiar(pagina - 1)}>Anterior</button>
          <span>Página {pagina} de {paginas}</span>
          <button type="button" disabled={pagina === paginas} onClick={() => cambiar(pagina + 1)}>Siguiente</button>
        </>
      )}
    </nav>
  );
}

function TablaPedidos({ pedidos }) {
  return (
    <table>
      <thead>
        <tr><th>Pedido</th><th>Cliente</th><th>Estado</th><th>Entrega</th><th className="numero">Total</th></tr>
      </thead>
      <tbody>
        {pedidos.map((p) => (
          <tr key={p.id}>
            <td className="fuerte"><a href={`#/pedidos/${p.id}`}>{p.numero}</a></td>
            <td data-titulo="Cliente">{p.cliente}</td>
            <td data-titulo="Estado"><Avance estado={p.estado} /></td>
            <td data-titulo="Entrega">{dia(p.fechaEntrega)}</td>
            <td data-titulo="Total" className="numero">{dinero(p.total)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Pedidos({ estado }) {
  const [texto, setTexto] = useState('');
  const [pagina, setPagina] = useState(1);
  const buscado = useRetraso(texto);
  const consulta = useConsulta('listarPedidos', { estado, texto: buscado, pagina });
  return (
    <>
      <Encabezado titulo="Pedidos">
        <button type="button" className="principal" onClick={() => ir('pedidos/nuevo')}>Nuevo pedido</button>
      </Encabezado>
      <div className="filtros" role="group" aria-label="Filtrar por estado">
        {FILTROS.map(([valor, nombre]) => (
          <button key={valor} type="button" aria-pressed={estado === valor} onClick={() => { setPagina(1); ir(valor ? `pedidos/estado/${valor}` : 'pedidos'); }}>
            {nombre}
          </button>
        ))}
      </div>
      <input
        className="buscar" type="search" aria-label="Buscar pedido" placeholder="Buscar por número o cliente"
        value={texto} onChange={(e) => { setTexto(e.target.value); setPagina(1); }}
      />
      <Resultado consulta={consulta} vacio={(d) => d.total === 0 && 'No hay pedidos con este filtro.'}>
        {(datos) => (
          <>
            <TablaPedidos pedidos={datos.pedidos} />
            <Paginas {...datos} cambiar={setPagina} />
          </>
        )}
      </Resultado>
    </>
  );
}
