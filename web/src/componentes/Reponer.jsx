import { useState } from 'react';
import { api } from '../api.js';
import { useAccion } from '../utiles.js';
import { Aviso, Campo, Dialogo } from './basicos.jsx';

function Formulario({ producto, alGuardar, alCerrar }) {
  const [unidades, setUnidades] = useState('');
  const guardar = useAccion(async () => {
    await api('reponerProducto', { id: producto.id, cantidad: unidades });
    alGuardar();
  });
  const total = producto.existencias + (Number(unidades) || 0);
  return (
    <Dialogo titulo={`Reponer ${producto.nombre}`} alCerrar={alCerrar}>
      <form onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(); }}>
        <Campo
          etiqueta="Unidades que llegaron" ayuda={`Hay ${producto.existencias}. Quedarán ${total}.`}
          type="number" inputMode="numeric" min="1" max="100000" step="1" required autoFocus
          value={unidades} onChange={(e) => setUnidades(e.target.value)}
        />
        <Aviso>{guardar.error}</Aviso>
        <div className="pie">
          <button type="button" onClick={alCerrar}>Volver</button>
          <button className="principal" disabled={guardar.ocupado}>Sumar al inventario</button>
        </div>
      </form>
    </Dialogo>
  );
}

/** Botón que suma al inventario las unidades recibidas de un producto. */
export function Reponer({ producto, alTerminar }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" aria-label={`Reponer ${producto.nombre}`} onClick={() => setAbierto(true)}>Reponer</button>
      {abierto && <Formulario producto={producto} alCerrar={() => setAbierto(false)} alGuardar={() => { setAbierto(false); alTerminar(); }} />}
    </>
  );
}
