// Prueba la APK en un emulador o teléfono conectado: node pruebas/e2e/android.js
// Requiere adb en el PATH (o en la variable ADB). Con APK_ANTERIOR comprueba también la actualización. Playwright no admite este WebView,
// así que las acciones van directo por el protocolo DevTools de la página.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { connect, createServer } from 'node:net';
import { iniciarServidor } from '../../servidor/iniciar.js';

const APP = 'co.aca.gestionpedidos';
const APK = `ejecutables/GestionPedidos-${JSON.parse(readFileSync('movil/package.json', 'utf8')).version}.apk`;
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
  const visibles = [...document.querySelectorAll(valor === undefined ? 'button, a, label' : 'label, input[aria-label]')];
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
  adb('shell', 'input', 'keyevent', 'KEYCODE_WAKEUP');
  adb('shell', 'wm', 'dismiss-keyguard');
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
    canal.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: expresion, returnByValue: true, userGesture: true } }));
  });
  const llamar = (...args) => evaluar(`(${usar})(...${JSON.stringify(args)})`);
  return {
    pulsar: (nombre) => hasta(() => llamar(nombre), `botón «${nombre}»`),
    llenar: (nombre, valor) => hasta(() => llamar(nombre, valor), `campo «${nombre}»`),
    ver: (texto) => hasta(() => evaluar(`document.body.innerText.includes(${JSON.stringify(texto)})`), `texto «${texto}»`),
    contiene: (texto) => evaluar(`document.body.innerText.includes(${JSON.stringify(texto)})`),
    /** Entrega al formulario una imagen ya tomada; que «Tomar foto» abre la cámara se comprueba aparte. */
    adjuntarFoto: () => evaluar(`document.createElement('canvas').toBlob((blob) => {
      const campo = document.querySelector('input[type=file]');
      const archivos = new DataTransfer();
      archivos.items.add(new File([blob], 'foto.png', { type: 'image/png' }));
      campo.files = archivos.files;
      campo.dispatchEvent(new Event('change', { bubbles: true }));
    })`),
    cerrar: () => canal.close(),
  };
}

async function captura(nombre) {
  await dormir(800);
  writeFileSync(`docs/evidencias/capturas/${nombre}.png`, adb('exec-out', 'screencap', '-p'));
}

async function entrar(app, rol = 'administrador', inicio = 'Ventas del mes') {
  await app.pulsar(`Usar ${rol}`);
  await app.pulsar('Entrar');
  await app.ver(inicio);
}

const shell = (...args) => adb('shell', ...args).toString();
const ubicar = (lat, lng) => adb('emu', 'geo', 'fix', String(lng), String(lat));
const instalar = (apk) => adb('install', '-r', apk);
/** Cierre en seco medio segundo después del último toque: sin la copia nativa, ahí se perdían datos. */
const cerrarApp = async (app) => {
  await dormir(500);
  app.cerrar();
  shell('am', 'force-stop', APP);
};

let app;

/* ---------- Actualizar desde la versión anterior ---------- */
if (process.env.APK_ANTERIOR) {
  adb('uninstall', APP);
  instalar(process.env.APK_ANTERIOR);
  app = await abrir();
  await entrar(app);
  await app.pulsar('Nuevo pedido');
  await app.llenar('Cliente', '3');
  await app.llenar('Agregar producto', '1');
  await app.pulsar('Crear pedido');
  await app.ver('PED-00007');
  await app.pulsar('Confirmar pedido');
  await app.ver('Iniciar preparación');
  await dormir(3000); // la versión 1.0 tarda en llevar los datos al disco
  await cerrarApp(app);
  instalar(APK);
  app = await abrir();
  await app.ver('PED-00007');
  await app.pulsar('PED-00007');
  await app.ver('Marcar como listo');
  await cerrarApp(app);
  console.log('ok  actualiza desde la versión anterior y conserva los pedidos');
}

/* ---------- Sin servidor ---------- */
instalar(APK);
shell('pm', 'clear', APP);
app = await abrir();
await app.ver('Usar administrador');
await captura('android-01-ingreso');
await entrar(app);
await app.pulsar('Nuevo pedido');
await app.llenar('Cliente', '3');
await app.llenar('Agregar producto', '1');
await app.llenar('Cantidad de Café del Huila 500 g', '4');
await app.pulsar('Crear pedido');
await app.ver('PED-00011');
await cerrarApp(app); // de golpe, sin dar tiempo a guardar
app = await abrir();
await app.pulsar('PED-00011');
await app.ver('119.700');
await captura('android-02-detalle');
console.log('ok  crea un pedido sin servidor y lo conserva aunque se cierre de golpe');

/* ---------- Jornada conectada al servidor ---------- */
const servidor = await iniciarServidor({ archivo: ':memory:', puerto: 0, host: '127.0.0.1', demo: true });
// Intermediario entre el teléfono y el servidor: permite cortar la red de verdad.
const abiertas = new Set();
let hayRed = true;
const red = createServer((entrada) => {
  if (!hayRed) return entrada.destroy();
  const salida = connect(servidor.puerto, '127.0.0.1');
  for (const [a, b] of [[entrada, salida], [salida, entrada]]) {
    abiertas.add(a);
    a.pipe(b);
    a.on('error', () => {}).on('close', () => { abiertas.delete(a); b.destroy(); });
  }
});
await new Promise((listo) => { red.listen(0, '127.0.0.1', listo); });
const cortar = () => {
  hayRed = false;
  abiertas.forEach((conexion) => conexion.destroy());
};
let token = '';
const oficina = async (metodo, ruta, datos) => {
  const r = await fetch(`http://127.0.0.1:${servidor.puerto}/api${ruta}`, {
    method: metodo, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: datos && JSON.stringify(datos),
  });
  const cuerpo = await r.json();
  assert.ok(r.ok, `${ruta}: ${cuerpo.error}`);
  return cuerpo;
};
({ token } = await oficina('POST', '/sesion', { correo: 'admin@pedidos.local', clave: 'Admin2026' }));
const { repartidores: [camilo] } = await oficina('GET', '/configuracion');
const ruta = await oficina('POST', '/rutas', { repartidorId: camilo.id, vehiculo: 'KJT482', pedidoIds: [3, 5] });
const posicion = async () => (await oficina('GET', '/monitoreo')).repartidores[0]?.posicion;
const llega = (lat, segundos) => hasta(async () => Math.abs((await posicion()).lat - lat) < 0.0005, `ubicación ${lat}`, segundos);

adb('reverse', 'tcp:3900', `tcp:${red.address().port}`); // 127.0.0.1:3900 del equipo Android
await app.pulsar('Ajustes');
await app.llenar('Dónde se guardan los datos', 'remoto');
await app.llenar('Dirección del servidor', 'http://127.0.0.1:3900');
await app.pulsar('Guardar conexión');
for (const permiso of ['ACCESS_FINE_LOCATION', 'ACCESS_COARSE_LOCATION', 'POST_NOTIFICATIONS']) shell('pm', 'grant', APP, `android.permission.${permiso}`);
ubicar(4.6352, -74.0817);
await entrar(app, 'repartidor', 'Hola, Camilo');
await app.pulsar('Entendido');
await captura('android-03-jornada');
await app.pulsar('Ponerme en línea');
await app.pulsar('Marcar 2 pedidos como enviados');
await app.pulsar('En reparto');
await llega(4.6352, 40);
await captura('android-04-ruta');
console.log('ok  inicia la jornada y comparte la ubicación');

await app.pulsar('Entregado');
await app.pulsar('Foto');
await app.pulsar('Tomar foto');
await hasta(async () => /ResumedActivity.*camera/i.test(shell('dumpsys', 'activity', 'activities')), 'cámara abierta');
shell('am', 'start', '-n', `${APP}/.MainActivity`);
await app.pulsar('Volver');
console.log('ok  «Tomar foto» abre la cámara');

shell('input', 'keyevent', 'KEYCODE_SLEEP');
await hasta(async () => shell('dumpsys', 'power').includes('mWakefulness=Asleep') || shell('dumpsys', 'power').includes('mWakefulness=Dozing'), 'pantalla apagada');
const BLOQUEO = Number(process.env.SEGUNDOS_BLOQUEO ?? 40);
const fechas = new Set();
let lat = 4.6352;
for (const fin = Date.now() + BLOQUEO * 1000; Date.now() < fin; await dormir(1500)) {
  lat += 0.0002;
  ubicar(lat.toFixed(4), -74.0817);
  fechas.add((await posicion()).fecha);
}
const momentos = [...fechas].map((f) => new Date(f).getTime());
const mayor = Math.max(...momentos.slice(1).map((m, i) => m - momentos[i])) / 1000;
assert.ok(momentos.length >= BLOQUEO / 15 && mayor <= 15, `${momentos.length} posiciones; la mayor espera fue de ${mayor} s`);
console.log(`ok  con la pantalla bloqueada ${BLOQUEO} s envía la ubicación (${momentos.length} veces, espera máxima ${mayor.toFixed(1)} s)`);

await oficina('PUT', `/rutas/${ruta.id}`, { repartidorId: camilo.id, vehiculo: 'KJT482', pedidoIds: [9, 3, 5] });
const inicioAlerta = Date.now();
await hasta(async () => shell('dumpsys', 'notification', '--noredact').includes('PED-00009'), 'notificación de la parada nueva', 20);
console.log(`ok  una parada prioritaria llega como notificación con la pantalla bloqueada (${((Date.now() - inicioAlerta) / 1000).toFixed(1)} s)`);
shell('input', 'keyevent', 'KEYCODE_WAKEUP');
await dormir(1500);
await captura('android-05-notificacion');
shell('wm', 'dismiss-keyguard');

/* ---------- Sin señal ---------- */
await app.ver('PED-00009');
await app.pulsar('Entendido');
cortar();
await app.pulsar('No entregado');
await app.llenar('Por qué no se entregó', 'ausente');
await app.adjuntarFoto();
await app.ver('Tomar otra foto');
await app.pulsar('Registrar novedad');
await app.ver('por enviar');
await cerrarApp(app);
app = await abrir();
await app.ver('Sin conexión');
await app.ver('por enviar');
await captura('android-06-sin-conexion');
hayRed = true;
await hasta(async () => (await oficina('GET', '/pedidos/9')).estado === 'fallido', 'envío del cambio pendiente', 30);
console.log('ok  guarda los cambios sin señal, los conserva si la app se cierra de golpe y los envía al volver la red');

for (let i = 0; i < 2; i++) {
  await app.pulsar('No entregado');
  await app.llenar('Por qué no se entregó', 'otro');
  await app.pulsar('Registrar novedad');
  await dormir(1500);
}
await app.pulsar('Desconectarme');
await app.ver('Ponerme en línea');
await hasta(async () => !shell('dumpsys', 'activity', 'services', APP).includes('isForeground=true'), 'fin del servicio de ubicación');
assert.equal(await posicion(), undefined);
console.log('ok  al finalizar la jornada deja de compartir la ubicación');

app.cerrar();
await servidor.cerrar();
process.exit(0);
