// Prueba la APK en un emulador o teléfono conectado: node pruebas/e2e/android.js
// Requiere adb en el PATH (o en la variable ADB). Playwright no admite este WebView,
// así que las acciones van directo por el protocolo DevTools de la página.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { iniciarServidor } from '../../servidor/iniciar.js';

const APP = 'co.aca.gestionpedidos';
const PUERTO_DEPURACION = 9333;
const adb = (...args) => execFileSync(process.env.ADB ?? 'adb', args, { maxBuffer: 50e6, timeout: 60_000 });
const dormir = (ms) => new Promise((listo) => setTimeout(listo, ms));

async function hasta(accion, descripcion, segundos = 25) {
  for (const fin = Date.now() + segundos * 1000; Date.now() < fin; await dormir(250)) {
    const valor = await accion().catch(() => null);
    if (valor) return valor;
  }
  throw new Error(`Se agotó la espera: ${descripcion}`);
}

// Se ejecuta dentro de la página: busca un control por su nombre visible y lo usa.
function usar(nombre, valor) {
  const visibles = [...document.querySelectorAll(valor === undefined ? 'button, a' : 'label, input[aria-label]')];
  const hallado = visibles.find((e) => (e.getAttribute('aria-label') ?? e.textContent).trim() === nombre);
  if (!hallado || hallado.disabled) return false;
  if (valor === undefined) {
    hallado.click();
    return true;
  }
  const campo = hallado.control ?? hallado;
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(campo), 'value').set.call(campo, valor);
  campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
  return true;
}

async function abrir() {
  adb('shell', 'am', 'start', '-W', '-n', `${APP}/.MainActivity`);
  const direccion = await hasta(async () => {
    const pid = adb('shell', 'pidof', APP).toString().trim();
    adb('forward', `tcp:${PUERTO_DEPURACION}`, `localabstract:webview_devtools_remote_${pid}`);
    const paginas = await (await fetch(`http://127.0.0.1:${PUERTO_DEPURACION}/json`, { signal: AbortSignal.timeout(3000) })).json();
    return paginas.find((p) => p.type === 'page')?.webSocketDebuggerUrl;
  }, 'apertura de la app');
  const canal = new WebSocket(direccion);
  await new Promise((listo, fallo) => { canal.onopen = listo; canal.onerror = fallo; });
  let siguiente = 0;
  const evaluar = (expresion) => new Promise((listo, fallo) => {
    const id = ++siguiente;
    const recibir = ({ data }) => {
      const mensaje = JSON.parse(data);
      if (mensaje.id !== id) return;
      canal.removeEventListener('message', recibir);
      if (mensaje.result?.exceptionDetails || mensaje.error) fallo(new Error(data));
      else listo(mensaje.result.result.value);
    };
    canal.addEventListener('message', recibir);
    canal.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expresion, returnByValue: true } }));
  });
  const llamar = (...args) => evaluar(`(${usar})(...${JSON.stringify(args)})`);
  return {
    pulsar: (nombre) => hasta(() => llamar(nombre), `botón «${nombre}»`),
    llenar: (nombre, valor) => hasta(() => llamar(nombre, valor), `campo «${nombre}»`),
    ver: (texto) => hasta(() => evaluar(`document.body.innerText.includes(${JSON.stringify(texto)})`), `texto «${texto}»`),
    contiene: (texto) => evaluar(`document.body.innerText.includes(${JSON.stringify(texto)})`),
    cerrar: () => canal.close(),
  };
}

async function captura(nombre) {
  await dormir(800);
  writeFileSync(`docs/evidencias/capturas/${nombre}.png`, adb('exec-out', 'screencap', '-p'));
}

async function entrar(app) {
  await app.pulsar('Usar administrador');
  await app.pulsar('Entrar');
  await app.ver('Ventas del mes');
}

adb('install', '-r', 'ejecutables/GestionPedidos-1.0.0.apk');
adb('shell', 'pm', 'clear', APP);
let app = await abrir();
await app.ver('Usar administrador');
await captura('android-01-ingreso');
await entrar(app);
await app.pulsar('Nuevo pedido');
await app.llenar('Cliente', '3');
await app.llenar('Agregar producto', '1');
await app.llenar('Cantidad de Café del Huila 500 g', '4');
await app.pulsar('Crear pedido');
await app.ver('PED-00007');
await app.ver('119.700');
await captura('android-02-detalle');
app.cerrar();
adb('shell', 'am', 'force-stop', APP);
console.log('ok  crea un pedido sin servidor');

app = await abrir();
await app.ver('PED-00007');
await captura('android-03-panel');
console.log('ok  conserva el pedido al reabrir');

// 127.0.0.1:3900 del equipo Android se redirige a este computador.
const servidor = await iniciarServidor({ archivo: ':memory:', puerto: 0, host: '127.0.0.1', demo: true });
adb('reverse', 'tcp:3900', `tcp:${servidor.puerto}`);
await app.pulsar('Ajustes');
await app.llenar('Dónde se guardan los datos', 'remoto');
await app.llenar('Dirección del servidor', 'http://127.0.0.1:3900');
await app.pulsar('Guardar conexión');
await entrar(app);
await app.ver('PED-00006');
assert.equal(await app.contiene('PED-00007'), false);
console.log('ok  se conecta al servidor web');

app.cerrar();
await servidor.cerrar();
process.exit(0);
