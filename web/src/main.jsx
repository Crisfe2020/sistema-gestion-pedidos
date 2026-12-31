import '@fontsource-variable/archivo';
import './estilos.css';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';

if (import.meta.env.PROD && !__MODO_LOCAL__) navigator.serviceWorker?.register('./sw.js').catch(() => {});

createRoot(document.getElementById('raiz')).render(<App />);
