import { useEffect, useState } from 'react';
import { api } from './api.js';
import { esNativo, notificarAlertas, seguirUbicacion } from './nativo.js';

/** Dentro del rango de 5 a 15 segundos que pide el requerimiento. */
const INTERVALO = 8000;

const SIN_SENAL = {
  1: 'Activa la ubicación y permite usarla, para que la empresa y tus clientes vean tu avance.',
  2: 'No hay señal de GPS.',
  3: 'Buscando señal de GPS…',
};

/** Mantiene la pantalla encendida: un navegador suspende el GPS al bloquear el teléfono. */
function mantenerPantalla() {
  let bloqueo = null;
  const pedir = async () => {
    if (document.visibilityState === 'visible') bloqueo = await navigator.wakeLock?.request('screen').catch(() => null);
  };
  pedir();
  document.addEventListener('visibilitychange', pedir);
  return () => {
    document.removeEventListener('visibilitychange', pedir);
    bloqueo?.release();
  };
}

function seguirEnNavegador(alMover, alFallar) {
  const vigia = navigator.geolocation.watchPosition(
    ({ coords }) => alMover(coords),
    ({ code }) => alFallar(code),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
  );
  const soltarPantalla = mantenerPantalla();
  return () => {
    navigator.geolocation.clearWatch(vigia);
    soltarPantalla();
  };
}

const seguir = esNativo ? seguirUbicacion : seguirEnNavegador;

/** Envía la ubicación mientras la jornada esté activa. Devuelve la última y un aviso si no es posible. */
export function useGps(activa) {
  const [aviso, setAviso] = useState('');
  const [posicion, setPosicion] = useState(null);
  useEffect(() => {
    if (!activa) return undefined;
    let ultima = null;
    let enviada = 0;
    const enviar = () => {
      if (!ultima || Date.now() - enviada < INTERVALO) return;
      enviada = Date.now();
      const { latitude: lat, longitude: lng, accuracy: precision } = ultima;
      setPosicion({ lat, lng });
      // Una posición perdida no se guarda: la siguiente la reemplaza.
      api('registrarPosicion', { lat, lng, precision }).then(({ alertas }) => notificarAlertas(alertas), () => {});
    };
    // Con la pantalla bloqueada Android frena los relojes de la página, pero no las posiciones.
    const dejar = seguir((lectura) => {
      ultima = lectura;
      setAviso('');
      enviar();
    }, (codigo) => setAviso(SIN_SENAL[codigo]));
    const reloj = setInterval(enviar, 1000);
    return () => {
      dejar();
      clearInterval(reloj);
      setAviso('');
      setPosicion(null);
    };
  }, [activa]);
  return { aviso, posicion };
}
