import { describe, expect, it } from 'vitest';
import { normalizarDireccion, numeroWhatsApp } from '../../nucleo/direcciones.js';
import * as geo from '../../nucleo/geo.js';

const MEDIODIA = '2026-03-10T17:00:00Z';
const HORA_PICO = '2026-03-10T12:30:00Z'; // 7:30 a. m. en Bogotá
/** Puntos repetibles alrededor de Bogotá. */
function puntos(cuantos, semilla = 7) {
  let n = semilla;
  const azar = () => (n = (n * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: cuantos }, (_, id) => ({ id, lat: 4.55 + azar() * 0.2, lng: -74.15 + azar() * 0.13 }));
}
const costo = (orden, min) => orden.reduce(([total, previo], n) => [total + min[previo][n], n], [0, 0])[0];
const permutar = (l) => (l.length < 2 ? [l] : l.flatMap((x, i) => permutar(l.toSpliced(i, 1)).map((r) => [x, ...r])));

describe('optimización de rutas', () => {
  it('mide distancias conocidas', () => {
    expect(geo.distancia({ lat: 4.711, lng: -74.072 }, { lat: 6.244, lng: -75.581 })).toBeCloseTo(239, -1);
  });
  it('queda a menos de 5 % del óptimo exacto con 7 paradas', () => {
    for (const semilla of [1, 2, 3, 4, 5]) {
      const { min } = geo.matrizEstimada(puntos(8, semilla), MEDIODIA);
      const nodos = [1, 2, 3, 4, 5, 6, 7];
      const exacto = Math.min(...permutar(nodos).map((orden) => costo(orden, min)));
      expect(costo(geo.optimizar(nodos, min), min)).toBeLessThanOrEqual(exacto * 1.05);
    }
  });
  it('RNF-02: ordena 50 paradas en menos de 5 segundos, sin perder ni repetir', () => {
    const { min } = geo.matrizEstimada(puntos(51), MEDIODIA);
    const nodos = Array.from({ length: 50 }, (_, i) => i + 1);
    const inicio = performance.now();
    const orden = geo.optimizar(nodos, min);
    expect(performance.now() - inicio).toBeLessThan(5000);
    expect(orden.toSorted((a, b) => a - b)).toEqual(nodos);
    expect(costo(orden, min)).toBeLessThan(costo(nodos, min) / 2);
  });
  it('pone primero las paradas prioritarias', () => {
    const lista = puntos(9).map((p, i) => ({ ...p, prioridad: i === 5 || i === 8 }));
    const { min } = geo.matrizEstimada([{ lat: 4.63, lng: -74.08 }, ...lista], MEDIODIA);
    expect(geo.optimizarConPrioridad(lista, min).slice(0, 2).toSorted()).toEqual([6, 9]);
  });
  it('tarda más en hora pico', () => {
    const [a, b] = puntos(2);
    expect(geo.minutosEntre(a, b, HORA_PICO)).toBeGreaterThan(geo.minutosEntre(a, b, MEDIODIA));
  });
  it('reparte todos los puntos en grupos parejos', () => {
    const grupos = geo.repartir(puntos(31), { lat: 4.65, lng: -74.08 }, 4);
    expect(grupos.flat()).toHaveLength(31);
    for (const grupo of grupos) expect([7, 8]).toContain(grupo.length);
  });
});

describe('direcciones colombianas', () => {
  it.each([
    ['cra 15 # 42-10', 'Carrera 15 # 42-10'],
    ['KRA. 15 No. 42 - 10', 'Carrera 15 # 42-10'],
    ['Cr15 #42-10', 'Carrera 15 # 42-10'],
    ['cl 100 nro 14 – 46 torre 2', 'Calle 100 # 14-46 torre 2'],
    ['Av Cra 30 # 45A-12', 'Avenida Carrera 30 # 45A-12'],
    ['ac 26 # 59-51', 'Avenida Calle 26 # 59-51'],
    ['Dg 40 sur n° 8 - 21', 'Diagonal 40 sur # 8-21'],
    ['tv 22 bis #60-15', 'Transversal 22 bis # 60-15'],
    ['Av. Boyacá # 80-94', 'Avenida Boyacá # 80-94'],
    ['Vereda El Salitre, finca 3', 'Vereda El Salitre, finca 3'],
    ['', ''],
  ])('%s → %s', (entrada, salida) => expect(normalizarDireccion(entrada)).toBe(salida));
  it('solo los celulares reciben WhatsApp', () => {
    expect(numeroWhatsApp('300 555 0101')).toBe('573005550101');
    expect(numeroWhatsApp('+57 300-555-0101')).toBe('573005550101');
    expect(numeroWhatsApp('601 555 0101')).toBeNull();
    expect(numeroWhatsApp(undefined)).toBeNull();
  });
});
