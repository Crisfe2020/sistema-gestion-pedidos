/** Servicios de terceros. Todos son opcionales y, si fallan, el sistema sigue funcionando. */
const ESPERA = 4000;
const PAUSA_GEOCODIFICADOR = 1100;

async function pedirJson(url, opciones) {
  const respuesta = await fetch(url, { ...opciones, signal: AbortSignal.timeout(ESPERA) });
  if (!respuesta.ok) throw new Error(`Respuesta ${respuesta.status}`);
  return respuesta.json();
}

/** Distancias por calles reales con un servidor OSRM; sin él se usa la estimación propia. */
export function crearMatriz(base) {
  if (!base) return undefined;
  return async (puntos) => {
    const lista = puntos.map(({ lat, lng }) => `${lng},${lat}`).join(';');
    try {
      const { durations, distances } = await pedirJson(`${base}/table/v1/driving/${lista}?annotations=duration,distance`);
      const completa = [...durations, ...distances].flat().every(Number.isFinite);
      if (!completa) throw new Error('Hay puntos sin conexión por calles');
      return { min: durations.map((f) => f.map((s) => s / 60)), km: distances.map((f) => f.map((m) => m / 1000)), fuente: 'calles' };
    } catch (error) {
      console.warn(`Rutas por calles no disponibles, se usa la estimación: ${error.message}`);
      return undefined;
    }
  };
}

/** Busca direcciones en un servidor Nominatim, de a una por segundo como pide su política de uso. */
export function crearGeocodificador(base) {
  if (!base) return undefined;
  let turno = Promise.resolve();
  const consultar = async ({ direccion, barrio, ciudad }) => {
    const buscar = (texto) => {
      const consulta = new URLSearchParams({ q: texto, format: 'jsonv2', countrycodes: 'co', limit: '5', 'accept-language': 'es' });
      return pedirJson(`${base}/search?${consulta}`, { headers: { 'User-Agent': 'sistema-gestion-pedidos/2.0' } });
    };
    const lugares = await buscar([direccion.replace('# ', ''), barrio, ciudad].filter(Boolean).join(', '));
    return lugares.map(({ lat, lon, display_name: nombre }) => ({ lat: Number(lat), lng: Number(lon), nombre }));
  };
  return (lugar) => {
    const respuesta = turno.then(() => consultar(lugar)).catch((error) => {
      console.warn(`Geocodificador no disponible: ${error.message}`);
      return [];
    });
    turno = respuesta.then(() => new Promise((listo) => { setTimeout(listo, PAUSA_GEOCODIFICADOR).unref(); }));
    return respuesta;
  };
}

/**
 * Envía cada aviso pendiente a AVISOS_URL (WhatsApp, SMS o correo según el proveedor).
 * Los pendientes quedan en la base: si el servidor se reinicia, salen al volver.
 */
export function enviarAvisos({ almacen, servicio, avisosUrl, urlPublica }) {
  let ocupado = false;
  const enviar = async (aviso) => {
    const { id: token } = almacen.buscar('seguimientos', 'pedidoId', aviso.pedidoId);
    const { canal, destino, mensaje, tipo } = aviso;
    const cuerpo = { canal, destino, tipo, mensaje: `${mensaje} ${urlPublica}/#/seguimiento/${token}` };
    const estado = await fetch(avisosUrl, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo), signal: AbortSignal.timeout(ESPERA),
    }).then((r) => (r.ok ? 'enviada' : 'error'), () => 'error');
    almacen.guardar('notificaciones', { ...aviso, estado });
  };
  const vaciar = async () => {
    if (ocupado) return;
    ocupado = true;
    for (let lote; (lote = almacen.filtrar('notificaciones', 'estado', 'pendiente')).length; ) for (const aviso of lote) await enviar(aviso);
    ocupado = false;
  };
  servicio.escuchar(() => setImmediate(vaciar));
  setImmediate(vaciar);
}
