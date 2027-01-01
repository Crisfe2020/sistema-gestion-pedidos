import '@fontsource-variable/overpass';
import './estilos.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import { restaurarDuradero } from './nativo.js';

if (import.meta.env.PROD && !__MODO_LOCAL__) navigator.serviceWorker?.register('./sw.js').catch(() => {});

restaurarDuradero()
  .catch(() => {}) // sin la copia nativa queda la del navegador
  .then(() => createRoot(document.getElementById('raiz')).render(<App />));
