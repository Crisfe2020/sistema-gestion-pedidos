import { useEffect, useState } from 'react';
import { api } from './api.js';

/** Dentro del rango de 5 a 15 segundos que pide el requerimiento. */
const INTERVALO = 8000;

const SIN_SENAL = { 1: 'Permite la ubicación en el navegador para que la empresa y tus clientes vean tu avance.', 2: 'No hay señal de GPS.', 3: 'Buscando señal de GPS…' };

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

/** Envía la ubicación mientras la jornada esté activa. Devuelve un aviso si no es posible. */
export function useGps(activa) {
  const [aviso, setAviso] = useState('');
  useEffect(() => {
    if (!activa || !navigator.geolocation) return undefined;
    let ultima = null;
    const enviar = () => {
      if (!ultima) return;
      const { latitude: lat, longitude: lng, accuracy: precision } = ultima.coords;
      // Una posición perdida no se guarda: la siguiente la reemplaza.
      api('registrarPosicion', { lat, lng, precision }).catch(() => {});
    };
    const vigia = navigator.geolocation.watchPosition(
      (posicion) => {
        const primera = !ultima;
        ultima = posicion;
        setAviso('');
        if (primera) enviar();
      },
      ({ code }) => setAviso(SIN_SENAL[code]),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20_000 },
    );
    const reloj = setInterval(enviar, INTERVALO);
    const soltarPantalla = mantenerPantalla();
    return () => {
      navigator.geolocation.clearWatch(vigia);
      clearInterval(reloj);
      soltarPantalla();
      setAviso('');
    };
  }, [activa]);
  return aviso;
}
