import { join } from 'node:path';
import { app, BrowserWindow, dialog, Menu, shell } from 'electron';
import { iniciarServidor } from '../servidor/iniciar.js';

// Puerto fijo: la dirección debe ser la misma en cada inicio para conservar la sesión.
const PUERTO = 47821;
let servidor;
let ventana;

function abrirVentana() {
  const origen = `http://127.0.0.1:${servidor.puerto}`;
  ventana = new BrowserWindow({
    width: 1280, height: 820, minWidth: 380, minHeight: 600, backgroundColor: '#f3f6f5',
    icon: join(app.getAppPath(), 'icono.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  ventana.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  ventana.webContents.on('will-navigate', (evento, url) => {
    if (new URL(url).origin !== origen) evento.preventDefault();
  });
  ventana.webContents.session.setPermissionRequestHandler((_contenido, _permiso, responder) => responder(false));
  ventana.loadURL(origen);
}

async function iniciar() {
  await app.whenReady();
  Menu.setApplicationMenu(null);
  servidor = await iniciarServidor({
    archivo: join(app.getPath('userData'), 'pedidos.db'),
    puerto: PUERTO, host: '127.0.0.1', carpetaWeb: join(app.getAppPath(), 'web'), demo: true,
  });
  abrirVentana();
}

if (app.requestSingleInstanceLock()) {
  app.on('second-instance', () => {
    if (ventana?.isMinimized()) ventana.restore();
    ventana?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('will-quit', () => servidor?.cerrar());
  iniciar().catch((error) => {
    const detalle = error.code === 'EADDRINUSE' ? `Otro programa está usando el puerto ${PUERTO}. Ciérralo y vuelve a abrir la aplicación.` : error.message;
    dialog.showErrorBox('No se pudo abrir Gestión de Pedidos', detalle);
    app.exit(1);
  });
} else {
  app.quit();
}
