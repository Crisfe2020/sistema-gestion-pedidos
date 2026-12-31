import { networkInterfaces } from 'node:os';
import { join } from 'node:path';
import { clave, correo } from '../nucleo/reglas.js';
import { iniciarServidor } from './iniciar.js';

const { env } = process;
const raiz = join(import.meta.dirname, '..');
const produccion = env.NODE_ENV === 'production';
const enRed = process.argv.includes('--red'); // permite entrar desde teléfonos de la misma red Wi-Fi

// En producción no existen cuentas de demostración: el administrador se define por entorno.
if (produccion && !(env.ADMIN_CORREO && env.ADMIN_CLAVE)) {
  console.error('Define ADMIN_CORREO y ADMIN_CLAVE antes de iniciar en producción.');
  process.exit(1);
}

const servidor = await iniciarServidor({
  archivo: env.BASE_DATOS ?? join(raiz, 'datos', 'pedidos.db'),
  puerto: Number(env.PORT ?? 3000),
  host: env.HOST ?? (produccion || enRed ? '0.0.0.0' : '127.0.0.1'),
  carpetaWeb: join(raiz, 'web', 'dist'),
  origenes: (env.CORS_ORIGENES ?? '').split(',').filter(Boolean),
  demo: !produccion,
  admin: produccion ? { correo: correo(env.ADMIN_CORREO), clave: clave(env.ADMIN_CLAVE) } : undefined,
  servicios: {
    osrmUrl: env.OSRM_URL,
    geocodificadorUrl: env.GEOCODIFICADOR_URL ?? 'https://nominatim.openstreetmap.org',
    avisosUrl: env.AVISOS_URL,
    urlPublica: env.URL_PUBLICA ?? '',
  },
});
console.log(`Sistema de pedidos en http://localhost:${servidor.puerto}`);
if (enRed) {
  const direcciones = Object.values(networkInterfaces()).flat().filter((d) => d.family === 'IPv4' && !d.internal);
  for (const { address } of direcciones) console.log(`Desde el teléfono: http://${address}:${servidor.puerto}`);
}

for (const senal of ['SIGINT', 'SIGTERM']) {
  process.once(senal, () => servidor.cerrar().then(() => process.exit(0)));
}
