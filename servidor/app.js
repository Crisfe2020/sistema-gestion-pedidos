import express from 'express';
import { ErrorDominio } from '../nucleo/errores.js';
import { OPERACIONES } from '../nucleo/operaciones.js';

/** Orígenes de las apps propias: WebView de Android y Electron. */
const ORIGENES_PROPIOS = ['http://localhost', 'http://127.0.0.1:47821'];

const CABECERAS = {
  'Content-Security-Policy':
    "default-src 'self'; connect-src 'self' http: https:; img-src 'self' data: blob: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  // OpenStreetMap exige conocer el sitio de origen; nunca recibe la ruta ni el token.
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(self), camera=(self)',
};

const LATIDO = 20_000;
const leerToken = (req) => (req.get('authorization') ?? '').replace(/^Bearer /, '');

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

/**
 * Canal en vivo (Server-Sent Events). Solo dice «algo cambió»: cada cliente vuelve a
 * pedir sus datos por la API, así los permisos se comprueban siempre en un solo lugar.
 */
function abrirCanal(servicio, canales) {
  return async (req, res) => {
    const token = leerToken(req);
    const corresponde = await servicio.autorizarCanal({ token, seguimiento: req.params.token });
    res.set({ 'Content-Type': 'text/event-stream', 'X-Accel-Buffering': 'no' });
    res.flushHeaders();
    res.write(': conectado\n\n');
    const dejar = servicio.escuchar((evento) => corresponde(evento) && res.write('data: cambio\n\n'));
    const latido = setInterval(() => res.write(': latido\n\n'), LATIDO);
    canales.add(res);
    res.on('close', () => {
      clearInterval(latido);
      dejar();
      canales.delete(res);
    });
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
  api.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  api.get('/salud', (_req, res) => res.json({ estado: 'ok', demo }));
  const canales = new Set();
  api.get(['/eventos', '/seguimiento/:token/eventos'], abrirCanal(servicio, canales));
  for (const [nombre, { metodo, ruta, limite = '100kb' }] of Object.entries(OPERACIONES)) {
    api[metodo.toLowerCase()](ruta, express.json({ limit: limite }), async (req, res) => {
      const datos = { ...req.query, ...req.body, ...req.params };
      const resultado = await servicio.ejecutar(nombre, datos, leerToken(req));
      res.status(nombre.startsWith('crear') ? 201 : 200).json(resultado);
    });
  }
  api.use((_req, _res, next) => next(new ErrorDominio('Esa ruta no existe.', 404)));

  app.use('/api', api);
  if (carpetaWeb) app.use(express.static(carpetaWeb));
  app.use(manejarError);
  app.cerrarCanales = () => canales.forEach((canal) => canal.end());
  return app;
}
