import { useState } from 'react';
import { api } from '../api.js';
import { useAccion, useConsulta, useRetraso } from '../utiles.js';
import { Aviso, Campo, Confirmar, Dialogo, Encabezado, Resultado } from './basicos.jsx';

function Formulario({ singular, fila, campos, crear, editar, alGuardar, alCerrar, extra: Extra }) {
  const guardar = useAccion(async (evento) => {
    const datos = Object.fromEntries(new FormData(evento.target));
    if ('activo' in datos) datos.activo = datos.activo === 'true';
    await api(fila.id ? editar : crear, { ...datos, ...(fila.id && { id: fila.id }) });
    alGuardar();
  });
  return (
    <Dialogo titulo={fila.id ? `Editar ${singular}` : `Nuevo ${singular}`} alCerrar={alCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(e); }}>
        <div className="rejilla">
          {campos.filter((c) => !c.solo || c.solo === (fila.id ? 'editar' : 'crear')).map(({ solo: _solo, ...campo }) => (
            <Campo key={campo.name} {...campo} defaultValue={String(fila[campo.name] ?? campo.defaultValue ?? '')} />
          ))}
        </div>
        {Extra && <Extra inicial={fila} />}
        <Aviso>{guardar.error}</Aviso>
        <div className="pie">
          <button type="button" onClick={alCerrar}>Volver</button>
          <button className="principal" disabled={guardar.ocupado}>Guardar {singular}</button>
        </div>
      </form>
    </Dialogo>
  );
}

function Tabla({ filas, columnas, acciones }) {
  return (
    <table>
      <thead>
        <tr>
          {columnas.map((c) => <th key={c.titulo} className={c.clase}>{c.titulo}</th>)}
          {acciones && <th><span className="oculto">Acciones</span></th>}
        </tr>
      </thead>
      <tbody>
        {filas.map((fila) => (
          <tr key={fila.id}>
            {columnas.map((c) => <td key={c.titulo} className={c.clase} data-titulo={c.titulo}>{c.valor(fila)}</td>)}
            {acciones && <td className="botones">{acciones(fila)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Pantalla de listado, búsqueda, alta, edición y borrado de un catálogo. */
export function Catalogo({ titulo, singular, operaciones, columnas, campos, puedeEditar, puedeEliminar, buscable = true, extra, accion: Accion }) {
  const [texto, setTexto] = useState('');
  const [editada, setEditada] = useState(null);
  const [borrada, setBorrada] = useState(null);
  const buscado = useRetraso(texto);
  const consulta = useConsulta(operaciones.listar, buscable ? { texto: buscado } : {});
  const borrar = useAccion(async () => {
    await api(operaciones.eliminar, { id: borrada.id });
    setBorrada(null);
    consulta.recargar();
  });
  const acciones = (fila) => (
    <>
      {Accion && <Accion producto={fila} alTerminar={consulta.recargar} />}
      <button type="button" aria-label={`Editar ${fila.nombre}`} onClick={() => setEditada(fila)}>Editar</button>
      {puedeEliminar && (
        <button type="button" className="tenue" aria-label={`Eliminar ${fila.nombre}`} onClick={() => setBorrada(fila)}>Eliminar</button>
      )}
    </>
  );
  return (
    <>
      <Encabezado titulo={titulo}>
        {puedeEditar && <button type="button" className="principal" onClick={() => setEditada({})}>Nuevo {singular}</button>}
      </Encabezado>
      {buscable && (
        <input className="buscar" type="search" aria-label={`Buscar ${singular}`} placeholder={`Buscar ${singular}`} value={texto} onChange={(e) => setTexto(e.target.value)} />
      )}
      <Resultado
        consulta={consulta}
        vacio={(filas) => filas.length === 0 && (buscado ? `Ningún ${singular} coincide con «${buscado}».` : `Todavía no hay registros. Crea el primer ${singular}.`)}
      >
        {(filas) => <Tabla filas={filas} columnas={columnas} acciones={puedeEditar && acciones} />}
      </Resultado>
      {editada && (
        <Formulario
          singular={singular} fila={editada} extra={extra} campos={campos} crear={operaciones.crear} editar={operaciones.editar}
          alCerrar={() => setEditada(null)}
          alGuardar={() => { setEditada(null); consulta.recargar(); }}
        />
      )}
      {borrada && (
        <Confirmar
          titulo={`¿Eliminar ${borrada.nombre}?`}
          detalle="Dejará de aparecer en los listados. Los pedidos anteriores se conservan."
          accion={`Eliminar ${singular}`} ocupado={borrar.ocupado} error={borrar.error}
          alConfirmar={borrar.ejecutar} alCerrar={() => setBorrada(null)}
        />
      )}
    </>
  );
}
