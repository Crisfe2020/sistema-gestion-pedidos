import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { crearCuentas, sembrarDemo } from '../nucleo/semilla.js';
import { ServicioPedidos } from '../nucleo/servicio.js';
import { AlmacenSqlite } from './almacen-sqlite.js';
import { crearApp } from './app.js';

/** Abre la base, prepara las cuentas y escucha. Lo usan el servidor web y Electron. */
export async function iniciarServidor({ archivo, puerto, host, carpetaWeb, origenes, demo, admin }) {
  if (archivo !== ':memory:') mkdirSync(dirname(archivo), { recursive: true });
  const almacen = new AlmacenSqlite(archivo);
  if (demo) await sembrarDemo(almacen);
  if (admin) await crearCuentas(almacen, [{ nombre: 'Administrador', rol: 'admin', ...admin }]);
  const app = crearApp(new ServicioPedidos(almacen), { carpetaWeb, origenes, demo });
  const servidor = app.listen(puerto, host);
  try {
    await new Promise((listo, fallo) => servidor.once('listening', listo).once('error', fallo));
  } catch (error) {
    almacen.cerrar();
    throw error;
  }
  return {
    puerto: servidor.address().port,
    async cerrar() {
      // Deja terminar las solicitudes en curso, con un límite para no quedar esperando.
      const limite = setTimeout(() => servidor.closeAllConnections(), 3000);
      await new Promise((listo) => servidor.close(listo));
      clearTimeout(limite);
      almacen.cerrar();
    },
  };
}
