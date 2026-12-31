import { horaDe } from './fechas.js';

const RADIO_TIERRA = 6371;
/** Las calles alargan el recorrido frente a la línea recta. */
const DESVIO = 1.35;
export const MINUTOS_POR_ENTREGA = 5;
const PARTIDAS = 8;

const rad = (grados) => (grados * Math.PI) / 180;

/** Distancia en kilómetros en línea recta. */
export function distancia(a, b) {
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * RADIO_TIERRA * Math.asin(Math.sqrt(h));
}

/** Velocidad urbana típica (km/h) según la hora: es una estimación, no tráfico en vivo. */
export function velocidad(fecha) {
  const hora = horaDe(fecha);
  if ((hora >= 6 && hora < 9) || (hora >= 16 && hora < 20)) return 14;
  return hora >= 21 || hora < 5 ? 32 : 22;
}

const redondear = (valor) => Math.round(valor * 10) / 10;

export function minutosEntre(a, b, fecha) {
  return ((distancia(a, b) * DESVIO) / velocidad(fecha)) * 60;
}

export function matrizEstimada(puntos, fecha) {
  const km = puntos.map((a) => puntos.map((b) => distancia(a, b) * DESVIO));
  return { km, min: km.map((fila) => fila.map((d) => (d / velocidad(fecha)) * 60)), fuente: 'estimada' };
}

const costoDe = (orden, min, inicio) => {
  let total = 0;
  let previo = inicio;
  for (const nodo of orden) {
    total += min[previo][nodo];
    previo = nodo;
  }
  return total;
};

function vecinoMasCercano(nodos, min, inicio) {
  const libres = new Set(nodos);
  const orden = [];
  let actual = inicio;
  while (libres.size) {
    let mejor = null;
    for (const nodo of libres) if (mejor === null || min[actual][nodo] < min[actual][mejor]) mejor = nodo;
    orden.push(mejor);
    libres.delete(mejor);
    actual = mejor;
  }
  return orden;
}

/** Variantes 2-opt (invertir un tramo) y Or-opt (mover hasta tres paradas seguidas). */
function* variantes(orden) {
  for (let i = 0; i < orden.length - 1; i++) {
    for (let j = i + 1; j < orden.length; j++) {
      yield [...orden.slice(0, i), ...orden.slice(i, j + 1).reverse(), ...orden.slice(j + 1)];
    }
  }
  for (let largo = 1; largo <= 3; largo++) {
    for (let i = 0; i + largo <= orden.length; i++) yield* mover(orden, i, largo);
  }
}

function mover(orden, desde, largo) {
  const tramo = orden.slice(desde, desde + largo);
  const resto = [...orden.slice(0, desde), ...orden.slice(desde + largo)];
  return Array.from({ length: resto.length + 1 }, (_, j) => [...resto.slice(0, j), ...tramo, ...resto.slice(j)]);
}

function mejorVecina(orden, min, inicio) {
  let mejor = orden;
  let costo = costoDe(orden, min, inicio);
  for (const candidata of variantes(orden)) {
    const nuevo = costoDe(candidata, min, inicio);
    if (nuevo < costo - 1e-9) {
      mejor = candidata;
      costo = nuevo;
    }
  }
  return mejor;
}

function mejorar(partida, min, inicio) {
  let orden = partida;
  for (;;) {
    const siguiente = mejorVecina(orden, min, inicio);
    if (siguiente === orden) return orden;
    orden = siguiente;
  }
}

/**
 * Ordena los nodos minimizando el tiempo total desde `inicio`, sin regresar.
 * Prueba varias primeras paradas para no quedarse en una solución apenas local.
 */
export function optimizar(nodos, min, inicio = 0) {
  const primeras = nodos.toSorted((a, b) => min[inicio][a] - min[inicio][b]).slice(0, PARTIDAS);
  const intentos = primeras.map((primera) => {
    const resto = vecinoMasCercano(nodos.filter((n) => n !== primera), min, primera);
    return mejorar([primera, ...resto], min, inicio);
  });
  return intentos.sort((a, b) => costoDe(a, min, inicio) - costoDe(b, min, inicio))[0] ?? [];
}

/** Las paradas prioritarias van primero; cada grupo se optimiza por separado. */
export function optimizarConPrioridad(paradas, min) {
  const nodos = paradas.map((_, i) => i + 1);
  const urgentes = optimizar(nodos.filter((n) => paradas[n - 1].prioridad), min);
  return [...urgentes, ...optimizar(nodos.filter((n) => !paradas[n - 1].prioridad), min, urgentes.at(-1) ?? 0)];
}

/** Kilómetros y minutos acumulados al llegar a cada parada, sumando el tiempo de entrega. */
export function recorrer(orden, { km, min }) {
  let previo = 0;
  let kilometros = 0;
  let minutos = 0;
  return orden.map((nodo, i) => {
    kilometros += km[previo][nodo];
    minutos += min[previo][nodo] + (i > 0 ? MINUTOS_POR_ENTREGA : 0);
    previo = nodo;
    return { nodo, km: redondear(kilometros), llegadaMin: Math.round(minutos) };
  });
}

/** Reparte los puntos en grupos vecinos: barrido por ángulo alrededor de la bodega. */
export function repartir(puntos, centro, grupos) {
  const angulo = (p) => Math.atan2(p.lat - centro.lat, p.lng - centro.lng);
  const orden = puntos.toSorted((a, b) => angulo(a) - angulo(b));
  const saltos = orden.map((p, i) => (i === 0 ? angulo(p) - angulo(orden.at(-1)) + 2 * Math.PI : angulo(p) - angulo(orden[i - 1])));
  // El corte empieza en el mayor vacío para no separar puntos vecinos.
  const corte = saltos.indexOf(Math.max(...saltos));
  const girado = [...orden.slice(corte), ...orden.slice(0, corte)];
  return Array.from({ length: grupos }, (_, i) =>
    girado.slice(Math.round((i * girado.length) / grupos), Math.round(((i + 1) * girado.length) / grupos)),
  );
}

/** Minutos hasta cada parada pendiente desde la posición actual. */
export function estimarLlegadas(desde, puntos, fecha) {
  let previo = desde;
  let minutos = 0;
  return puntos.map((punto, i) => {
    if (i > 0) minutos += MINUTOS_POR_ENTREGA;
    if (previo && punto) minutos += minutosEntre(previo, punto, fecha);
    previo = punto ?? previo;
    return Math.max(1, Math.round(minutos));
  });
}
