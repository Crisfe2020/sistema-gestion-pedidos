import { useEffect, useState } from 'react';
import { CUENTAS_DEMO } from '../../../nucleo/semilla.js';
import { api, esDemo } from '../api.js';
import { Aviso, Campo } from '../componentes/basicos.jsx';
import { useAccion } from '../utiles.js';
import { Conexion } from './Ajustes.jsx';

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
      <img src="./icono.svg" alt="" width="56" height="56" />
      <h1>Gestión de Pedidos</h1>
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
    </main>
  );
}
