import { useState } from 'react';
import { api } from '../api.js';
import { useAccion } from '../utiles.js';
import { Aviso } from './basicos.jsx';
import { Mapa } from './Mapa.jsx';

function Resultados({ resultados, alElegir }) {
  if (!resultados) return null;
  if (resultados.length === 0) return <Aviso tipo="neutro">No encontramos esa dirección. Marca el punto tocando el mapa.</Aviso>;
  return (
    <>
      <Aviso tipo="neutro">El buscador suele encontrar la calle, pero no el número. Toca el mapa para marcar el punto exacto.</Aviso>
      <select aria-label="Resultados" onChange={(e) => alElegir(resultados[e.target.value])}>
        {resultados.map((r, i) => <option key={r.nombre + i} value={i}>{r.nombre}</option>)}
      </select>
    </>
  );
}

function Coordenadas({ punto }) {
  return (
    <>
      <input type="hidden" name="lat" value={punto?.lat ?? ''} readOnly />
      <input type="hidden" name="lng" value={punto?.lng ?? ''} readOnly />
    </>
  );
}

/** Ubica una dirección: la busca en el servidor y la persona confirma o corrige el punto. */
export function Ubicacion({ inicial }) {
  const [punto, setPunto] = useState(inicial.lat == null ? null : { lat: inicial.lat, lng: inicial.lng });
  const [resultados, setResultados] = useState(null);
  const buscar = useAccion(async (formulario) => {
    const { direccion, barrio, ciudad } = Object.fromEntries(new FormData(formulario));
    const respuesta = await api('geocodificar', { direccion, barrio, ciudad });
    formulario.elements.direccion.value = respuesta.direccion;
    setResultados(respuesta.resultados);
    if (respuesta.resultados[0]) setPunto(respuesta.resultados[0]);
  });
  return (
    <fieldset className="ubicacion">
      <legend>Ubicación en el mapa</legend>
      <button type="button" disabled={buscar.ocupado} onClick={(e) => buscar.ejecutar(e.target.form)}>
        {buscar.ocupado ? 'Buscando…' : 'Buscar la dirección'}
      </button>
      <Aviso>{buscar.error}</Aviso>
      <Resultados resultados={resultados} alElegir={setPunto} />
      <Mapa nombre="Elegir ubicación" alElegir={setPunto} puntos={punto ? [{ lat: punto.lat, lng: punto.lng, tipo: 'destino', texto: 'Punto de entrega' }] : []} />
      <small>{punto ? 'Revisa el punto y toca el mapa si necesitas corregirlo.' : 'Toca el mapa para marcar el punto de entrega.'}</small>
      <Coordenadas punto={punto} />
    </fieldset>
  );
}
