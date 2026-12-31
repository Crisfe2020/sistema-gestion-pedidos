import { useEffect, useId, useRef } from 'react';
import { NOMBRE_ESTADO, RUTA } from '../../../nucleo/reglas.js';

export function Campo({ etiqueta, ayuda, opciones, ...props }) {
  const id = useId();
  const comunes = { id, 'aria-describedby': ayuda ? `${id}-ayuda` : undefined, ...props };
  return (
    <div className="campo">
      <label htmlFor={id}>{etiqueta}</label>
      {opciones ? (
        <select {...comunes}>
          {opciones.map(([valor, texto]) => (
            <option key={valor} value={valor}>{texto}</option>
          ))}
        </select>
      ) : (
        <input autoComplete="off" {...comunes} />
      )}
      {ayuda && <small id={`${id}-ayuda`}>{ayuda}</small>}
    </div>
  );
}

export function Aviso({ children, tipo = 'error' }) {
  if (!children) return null;
  return <p className={`aviso ${tipo}`} role={tipo === 'error' ? 'alert' : 'status'}>{children}</p>;
}

export function Encabezado({ titulo, children }) {
  return (
    <header className="encabezado">
      <h1>{titulo}</h1>
      <div className="acciones">{children}</div>
    </header>
  );
}

/** Resuelve la espera, el error y la lista vacía de una consulta. */
export function Resultado({ consulta, vacio, children }) {
  if (consulta.error) {
    return (
      <div className="vacio" role="alert">
        <p>{consulta.error.message}</p>
        <button type="button" onClick={consulta.recargar}>Reintentar</button>
      </div>
    );
  }
  if (!consulta.datos) return <p className="vacio" role="status">Cargando…</p>;
  if (vacio?.(consulta.datos)) return <p className="vacio">{vacio(consulta.datos)}</p>;
  return children(consulta.datos);
}

/** Avance del pedido: un tramo por etapa. */
export function Avance({ estado }) {
  const etapa = RUTA.indexOf(estado);
  return (
    <span className={`avance ${estado}`}>
      <span className="tramos" aria-hidden="true">
        {RUTA.map((paso, i) => <i key={paso} className={i <= etapa ? 'hecho' : ''} />)}
      </span>
      {NOMBRE_ESTADO[estado]}
    </span>
  );
}

export function Pestanas({ nombre, opciones, actual, alElegir }) {
  return (
    <div className="filtros" role="group" aria-label={nombre}>
      {opciones.map(([valor, texto]) => (
        <button key={valor} type="button" aria-pressed={actual === valor} onClick={() => alElegir(valor)}>{texto}</button>
      ))}
    </div>
  );
}

export function Dialogo({ titulo, alCerrar, children }) {
  const ref = useRef(null);
  const id = useId();
  useEffect(() => {
    const dialogo = ref.current;
    dialogo.showModal();
    return () => dialogo.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); alCerrar(); }}>
      <h2 id={id}>{titulo}</h2>
      {children}
    </dialog>
  );
}

export function Confirmar({ titulo, detalle, accion, alConfirmar, alCerrar, ocupado, error }) {
  return (
    <Dialogo titulo={titulo} alCerrar={alCerrar}>
      <p>{detalle}</p>
      <Aviso>{error}</Aviso>
      <div className="pie">
        <button type="button" onClick={alCerrar}>Volver</button>
        <button type="button" className="peligro" onClick={alConfirmar} disabled={ocupado}>{accion}</button>
      </div>
    </Dialogo>
  );
}
