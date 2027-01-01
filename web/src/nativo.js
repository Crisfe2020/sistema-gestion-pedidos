import { Capacitor, CapacitorHttp, registerPlugin } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { Preferences } from '@capacitor/preferences';

/* Lo que solo puede hacer la aplicación instalada: ubicación con la pantalla bloqueada,
   notificaciones del sistema y red que Android no frena en segundo plano. */
export const esNativo = Capacitor.isNativePlatform();
const Ubicacion = registerPlugin('BackgroundGeolocation');
const CANAL = 'reparto';
const pausa = (ms) => new Promise((listo) => { setTimeout(listo, ms); });

/**
 * Android puede tardar en llevar localStorage al disco y perder lo último si la aplicación
 * se cierra de golpe. Por eso cada dato se copia además en el almacén nativo.
 */
export function guardarDuradero(clave, valor) {
  if (localStorage.getItem(clave) === valor) return;
  localStorage.setItem(clave, valor);
  if (esNativo) Preferences.set({ key: clave, value: valor }).catch(() => {});
}

export function olvidarDuradero(clave) {
  localStorage.removeItem(clave);
  if (esNativo) Preferences.set({ key: clave, value: '' }).catch(() => {}); // vacío: también hay que recordar el borrado
}

/** Al abrir, la copia nativa es la más reciente. */
export async function restaurarDuradero() {
  if (!esNativo) return;
  for (const key of (await Preferences.keys()).keys) {
    const { value } = await Preferences.get({ key });
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  }
}

export const abrirAjustes = () => Ubicacion.openSettings();

/** Misma forma que `fetch`: { estado, cuerpo }. */
export async function pedirNativo(url, { method, headers, body } = {}, espera) {
  const { status, data } = await CapacitorHttp.request({
    url, method: method ?? 'GET', headers, data: body && JSON.parse(body), connectTimeout: espera, readTimeout: espera,
  });
  return { estado: status, cuerpo: typeof data === 'object' ? data : null };
}

async function prepararAvisos() {
  const { display } = await LocalNotifications.requestPermissions();
  if (display === 'granted') await LocalNotifications.createChannel({ id: CANAL, name: 'Cambios en tu ruta', importance: 5, vibration: true });
}

const avisadas = new Set();

/** Muestra como notificación las alertas nuevas si la aplicación no está a la vista. */
export function notificarAlertas(alertas = []) {
  if (!esNativo) return;
  const nuevas = alertas.filter((a) => !avisadas.has(a.id));
  nuevas.forEach((a) => avisadas.add(a.id));
  if (!nuevas.length || document.visibilityState === 'visible') return;
  LocalNotifications.schedule({
    notifications: nuevas.map((a) => ({ id: a.id, title: 'Cambio en tu ruta', body: a.mensaje, channelId: CANAL, smallIcon: 'ic_reparto', isExactNotification: false })),
  }).catch(() => {});
}

/** El servicio de ubicación tarda un instante en estar disponible al abrir la aplicación. */
async function vigilar(opciones, alCambiar) {
  for (let intento = 0; intento < 10; intento++) {
    let sinServicio = false;
    const id = await Ubicacion.addWatcher(opciones, (posicion, error) => {
      if (error?.message === 'Service not running.') sinServicio = true;
      else alCambiar(posicion, error);
    });
    await pausa(300);
    if (!sinServicio) return id;
  }
  alCambiar(null, { code: 'SIN_SERVICIO' });
  return null;
}

/** Sigue la ubicación aunque la pantalla esté bloqueada. Devuelve cómo dejar de hacerlo. */
export function seguirUbicacion(alMover, alFallar) {
  let cerrado = false;
  const vigia = (async () => {
    await prepararAvisos().catch(() => {});
    if (cerrado) return null;
    return vigilar(
      { backgroundTitle: 'Estás en línea', backgroundMessage: 'Compartes tu ubicación con la empresa y tus clientes.', requestPermissions: true, distanceFilter: 0 },
      (posicion, error) => {
        if (cerrado) return;
        if (error) alFallar(error.code === 'NOT_AUTHORIZED' ? 1 : 2);
        else if (posicion) alMover(posicion);
      },
    );
  })();
  return () => {
    cerrado = true;
    vigia.then((id) => id && Ubicacion.removeWatcher({ id }));
  };
}
