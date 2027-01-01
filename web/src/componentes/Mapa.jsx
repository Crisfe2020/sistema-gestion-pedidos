import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useRef } from 'react';

const CENTRO = [4.6533, -74.0836];

function icono({ tipo, etiqueta = '' }) {
  const interior = document.createElement('span');
  interior.textContent = etiqueta;
  return L.divIcon({ className: `pin ${tipo}`, html: interior, iconSize: [34, 34], iconAnchor: [17, 17] });
}

/** El texto llega de datos del usuario: se inserta como texto, nunca como HTML. */
function globo(texto) {
  const nodo = document.createElement('span');
  nodo.textContent = texto;
  return nodo;
}

function dibujar(capa, { puntos, lineas }) {
  capa.clearLayers();
  for (const linea of lineas) L.polyline(linea.map((p) => [p.lat, p.lng]), { color: '#2138cc', weight: 5, opacity: 0.8, dashArray: '8 8' }).addTo(capa);
  for (const punto of puntos) {
    L.marker([punto.lat, punto.lng], { icon: icono(punto), alt: punto.texto, title: punto.texto, zIndexOffset: punto.tipo === 'repartidor' ? 1000 : 0 })
      .bindTooltip(globo(punto.texto))
      .addTo(capa);
  }
}

/** Mapa de OpenStreetMap. `puntos`: {lat, lng, tipo, etiqueta, texto}; `lineas`: listas de puntos. */
export function Mapa({ puntos, lineas = [], alElegir, nombre }) {
  const contenedor = useRef(null);
  const leaflet = useRef(null);
  const elegir = useRef(alElegir);
  const contenido = JSON.stringify({ puntos, lineas });
  const encuadre = puntos.map((p) => `${p.tipo}${p.tipo === 'repartidor' ? '' : `${p.lat},${p.lng}`}`).join('|');

  useEffect(() => {
    elegir.current = alElegir;
  });

  useEffect(() => {
    const mapa = L.map(contenedor.current, { center: CENTRO, zoom: 12, scrollWheelZoom: false, fadeAnimation: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(mapa);
    mapa.on('click', ({ latlng }) => elegir.current?.({ lat: latlng.lat, lng: latlng.lng }));
    mapa.attributionControl.setPrefix(false);
    leaflet.current = { mapa, capa: L.layerGroup().addTo(mapa) };
    const observador = new ResizeObserver(() => mapa.invalidateSize());
    observador.observe(contenedor.current);
    return () => {
      observador.disconnect();
      mapa.remove();
    };
  }, []);

  useEffect(() => {
    dibujar(leaflet.current.capa, JSON.parse(contenido));
  }, [contenido]);

  // Solo encuadra cuando cambian las paradas, para no mover el mapa mientras se mira.
  useEffect(() => {
    const visibles = JSON.parse(contenido).puntos.map((p) => [p.lat, p.lng]);
    if (visibles.length) leaflet.current.mapa.fitBounds(visibles, { padding: [36, 36], maxZoom: 16, animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [encuadre]);

  return <div ref={contenedor} className="mapa" role="region" aria-label={nombre} />;
}
