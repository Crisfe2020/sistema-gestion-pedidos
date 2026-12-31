import express from 'express';
import { ErrorDominio } from '../nucleo/errores.js';
import { OPERACIONES } from '../nucleo/operaciones.js';

/** Orígenes de las apps propias: WebView de Android y Electron. */
const ORIGENES_PROPIOS = ['http://localhost', 'http://127.0.0.1:47821'];

const CABECERAS = {
  'Content-Security-Policy':
    "default-src 'self'; connect-src 'self' http: https:; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
};

function cors(origenes) {
  return (req, res, next) => {
    const origen = req.get('origin');
    if (origen && origenes.includes(origen)) {
      res.set({
        'Access-Control-Allow-Origin': origen,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        Vary: 'Origin',
      });
      if (req.method === 'OPTIONS') return res.sendStatus(204);
    }
    next();
  };
}

function manejarError(error, _req, res, _next) {
  if (error instanceof ErrorDominio) return res.status(error.estado).json({ error: error.message });
  if (error.status >= 400 && error.status < 500) {
    return res.status(error.status).json({ error: 'La solicitud no tiene un formato válido.' });
  }
  console.error(error);
  res.status(500).json({ error: 'Algo falló en el servidor. Inténtalo de nuevo.' });
}

export function crearApp(servicio, { carpetaWeb, origenes = [], demo = false } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set(CABECERAS);
    next();
  });

  const api = express.Router();
  api.use(cors([...ORIGENES_PROPIOS, ...origenes]));
  api.use(express.json({ limit: '100kb' }));
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.get('/salud', (_req, res) => res.json({ estado: 'ok', demo }));
  for (const [nombre, { metodo, ruta }] of Object.entries(OPERACIONES)) {
    api[metodo.toLowerCase()](ruta, async (req, res) => {
      const token = (req.get('authorization') ?? '').replace(/^Bearer /, '');
      const datos = { ...req.query, ...req.body, ...req.params };
      const resultado = await servicio.ejecutar(nombre, datos, token);
      res.status(nombre.startsWith('crear') ? 201 : 200).json(resultado);
    });
  }
  api.use((_req, _res, next) => next(new ErrorDominio('Esa ruta no existe.', 404)));

  app.use('/api', api);
  if (carpetaWeb) app.use(express.static(carpetaWeb));
  app.use(manejarError);
  return app;
}
