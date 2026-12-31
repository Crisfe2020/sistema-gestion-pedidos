import { useState } from 'react';
import { api, guardarConexion, leerConexion, permiteLocal, probarServidor } from '../api.js';
import { Aviso, Campo, Encabezado } from '../componentes/basicos.jsx';
import { useAccion } from '../utiles.js';

/** Solo se conserva el origen: una ruta o credenciales en la dirección romperían las llamadas. */
function origenDe(texto) {
  if (!URL.canParse(texto) || !/^https?:/.test(texto)) throw new Error('Escribe una dirección completa, como https://pedidos.miempresa.com');
  return new URL(texto).origin;
}

export function Conexion() {
  const inicial = leerConexion();
  const [tipo, setTipo] = useState(inicial.url ? 'remoto' : 'propio');
  const [url, setUrl] = useState(inicial.url);
  const guardar = useAccion(async () => {
    if (tipo === 'propio') {
      guardarConexion({ modo: permiteLocal ? 'local' : 'servidor', url: '' });
    } else {
      const origen = origenDe(url);
      await probarServidor(origen);
      guardarConexion({ modo: 'servidor', url: origen });
    }
    location.hash = ''; // la ruta abierta puede no existir en la otra base
    location.reload();
  });
  return (
    <form className="tarjeta" onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(); }}>
      <h2>Conexión</h2>
      <Campo
        etiqueta="Dónde se guardan los datos" value={tipo} onChange={(e) => setTipo(e.target.value)}
        opciones={[['propio', permiteLocal ? 'En este dispositivo' : 'Servidor de esta aplicación'], ['remoto', 'Otro servidor']]}
      />
      {tipo === 'remoto' && <Campo etiqueta="Dirección del servidor" type="url" required placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} />}
      <p>Cambiar la conexión cierra la sesión. Los datos de una conexión no se copian a la otra.</p>
      <Aviso>{guardar.error}</Aviso>
      <div className="pie"><button className="principal" disabled={guardar.ocupado}>Guardar conexión</button></div>
    </form>
  );
}

function CambiarClave() {
  const [listo, setListo] = useState(false);
  const guardar = useAccion(async (formulario) => {
    setListo(false);
    await api('cambiarClave', Object.fromEntries(new FormData(formulario)));
    formulario.reset();
    setListo(true);
  });
  return (
    <form className="tarjeta" onSubmit={(e) => { e.preventDefault(); guardar.ejecutar(e.target); }}>
      <h2>Contraseña</h2>
      <Campo etiqueta="Contraseña actual" name="actual" type="password" autoComplete="current-password" required />
      <Campo etiqueta="Contraseña nueva" name="nueva" type="password" autoComplete="new-password" required minLength={8} ayuda="Mínimo 8 caracteres, con letras y números." />
      <Aviso>{guardar.error}</Aviso>
      {listo && <Aviso tipo="exito">Contraseña actualizada. Se cerraron tus otras sesiones.</Aviso>}
      <div className="pie"><button className="principal" disabled={guardar.ocupado}>Cambiar contraseña</button></div>
    </form>
  );
}

export function Ajustes({ usuario, salir }) {
  return (
    <>
      <Encabezado titulo="Ajustes">
        <button type="button" onClick={salir}>Cerrar sesión</button>
      </Encabezado>
      <p>Sesión de {usuario.nombre} ({usuario.correo})</p>
      <div className="ajustes">
        <CambiarClave />
        <Conexion />
      </div>
    </>
  );
}
