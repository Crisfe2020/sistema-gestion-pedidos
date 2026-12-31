import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { api } from './api.js';

const pesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
const fechaCorta = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });
const fechaLarga = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });

export const dinero = (valor) => pesos.format(valor || 0); // evita «-$ 0»
export const fecha = (iso) => fechaCorta.format(new Date(iso));
export const fechaHora = (iso) => fechaLarga.format(new Date(iso));

function escucharRuta(avisar) {
  window.addEventListener('hashchange', avisar);
  return () => window.removeEventListener('hashchange', avisar);
}

/** Ruta actual a partir del hash: `#/pedidos/3` → ['pedidos', '3']. */
export function useRuta() {
  const hash = useSyncExternalStore(escucharRuta, () => location.hash);
  return hash.replace(/^#\/?/, '').split('/').filter(Boolean);
}

export const ir = (ruta) => {
  location.hash = `#/${ruta}`;
};

/** Consulta una operación y la repite cuando cambian sus datos. Ignora respuestas atrasadas. */
export function useConsulta(nombre, datos = {}) {
  const firma = JSON.stringify(datos);
  const [estado, setEstado] = useState({ datos: null, error: null });
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    let vigente = true;
    api(nombre, JSON.parse(firma)).then(
      (resultado) => vigente && setEstado({ datos: resultado, error: null }),
      (error) => vigente && setEstado({ datos: null, error }),
    );
    return () => {
      vigente = false;
    };
  }, [nombre, firma, vuelta]);
  const recargar = useCallback(() => setVuelta((v) => v + 1), []);
  return { ...estado, recargar };
}

/** Envía una acción evitando dobles envíos y conserva el mensaje de error. */
export function useAccion(accion) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState('');
  async function ejecutar(...args) {
    if (ocupado) return;
    setOcupado(true);
    setError('');
    try {
      await accion(...args);
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setOcupado(false);
    }
  }
  return { ejecutar, ocupado, error };
}

export function useRetraso(valor, ms = 250) {
  const [retrasado, setRetrasado] = useState(valor);
  useEffect(() => {
    const reloj = setTimeout(() => setRetrasado(valor), ms);
    return () => clearTimeout(reloj);
  }, [valor, ms]);
  return retrasado;
}
