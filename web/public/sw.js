// Guarda la interfaz (nunca los datos) para que el repartidor pueda reabrir la página sin señal.
const CACHE = 'pedidos-interfaz';

async function guardarInterfaz() {
  const cache = await caches.open(CACHE);
  const inicio = await fetch('./', { cache: 'no-cache' });
  const archivos = [...(await inicio.clone().text()).matchAll(/"(\.\/assets\/[^"]+)"/g)].map((m) => m[1]);
  await cache.put('./', inicio);
  await cache.addAll(archivos);
}

/** Red primero: así una versión nueva se ve de inmediato. */
async function abrirPagina(solicitud) {
  try {
    return await fetch(solicitud);
  } catch {
    return (await caches.match('./')) ?? Response.error();
  }
}

/** Los archivos de assets/ llevan su huella en el nombre: nunca cambian de contenido. */
async function servirArchivo(solicitud) {
  const guardado = await caches.match(solicitud);
  if (guardado) return guardado;
  const respuesta = await fetch(solicitud);
  if (respuesta.ok) await (await caches.open(CACHE)).put(solicitud, respuesta.clone());
  return respuesta;
}

self.addEventListener('install', (evento) => evento.waitUntil(caches.delete(CACHE).then(guardarInterfaz).then(() => self.skipWaiting())));
self.addEventListener('activate', (evento) => evento.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (evento) => {
  const { request } = evento;
  const { origin, pathname } = new URL(request.url);
  if (request.method !== 'GET' || origin !== location.origin) return;
  if (request.mode === 'navigate') evento.respondWith(abrirPagina(request));
  else if (pathname.includes('/assets/')) evento.respondWith(servirArchivo(request));
});
