import { useEffect, useState } from 'react';
import { CUENTAS_DEMO } from '../../../nucleo/semilla.js';
import { api, esDemo } from '../api.js';
import { Aviso, Campo } from '../componentes/basicos.jsx';
import { useAccion } from '../utiles.js';
import { Conexion } from './Ajustes.jsx';

/** Una ruta de tres paradas; decorativa. */
function Trayecto() {
  const paradas = [[90, 330, '1'], [330, 210, '2'], [540, 70, '3']];
  return (
    <svg viewBox="0 0 640 400" aria-hidden="true">
      <path d="M-60 330 90 330 200 330 200 210 330 210 440 210 440 70 540 70 720 70" fill="none" stroke="#ffd01f" strokeWidth="12" strokeLinejoin="round" strokeLinecap="round" />
      {paradas.map(([x, y, n]) => (
        <g key={n} transform={`translate(${x - 44} ${y - 44})`}>
          <rect width="88" height="88" rx="18" fill="#131a4d" />
          <rect x="7" y="7" width="74" height="74" rx="12" fill="none" stroke="#fff" strokeWidth="4" />
          <text x="44" y="64" fill="#fff" fontSize="52" fontWeight="800" textAnchor="middle">{n}</text>
        </g>
      ))}
    </svg>
  );
}

export function Ingreso({ alEntrar }) {
  const [cuenta, setCuenta] = useState({ correo: '', clave: '' });
  const [demo, setDemo] = useState(false);
  const [conexion, setConexion] = useState(false);
  const entrar = useAccion(async () => alEntrar((await api('iniciarSesion', cuenta)).usuario));
  const cambiar = (e) => setCuenta({ ...cuenta, [e.target.name]: e.target.value });

  useEffect(() => {
    esDemo().then(setDemo, () => setDemo(false));
  }, []);

  return (
    <main className="ingreso">
      <div className="portada">
        <h1>Gestión de Pedidos</h1>
        <Trayecto />
      </div>
      <div className="acceso">
        <h2>Entra a tu cuenta</h2>
        <form onSubmit={(e) => { e.preventDefault(); entrar.ejecutar(); }}>
          <Campo etiqueta="Correo" name="correo" type="email" autoComplete="username" required value={cuenta.correo} onChange={cambiar} />
          <Campo etiqueta="Contraseña" name="clave" type="password" autoComplete="current-password" required value={cuenta.clave} onChange={cambiar} />
          <Aviso>{entrar.error}</Aviso>
          <button className="principal" disabled={entrar.ocupado}>{entrar.ocupado ? 'Entrando…' : 'Entrar'}</button>
        </form>
        {demo && (
          <div className="demo">
            <p>Cuentas de demostración</p>
            {CUENTAS_DEMO.slice(0, 3).map(({ correo, clave, rol }) => (
              <button key={rol} type="button" onClick={() => setCuenta({ correo, clave })}>
                Usar {rol === 'admin' ? 'administrador' : rol}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="tenue" aria-expanded={conexion} onClick={() => setConexion(!conexion)}>Configurar conexión</button>
        {conexion && <Conexion />}
      </div>
    </main>
  );
}
