import { describe, expect, it } from 'vitest';
import * as reglas from '../../nucleo/reglas.js';

describe('calcularTotales', () => {
  it('suma líneas con distintas tasas de IVA', () => {
    const items = [{ cantidad: 2, precio: 10_000, iva: 19 }, { cantidad: 1, precio: 5_000, iva: 0 }];
    expect(reglas.calcularTotales(items)).toEqual({ subtotal: 25_000, descuento: 0, iva: 3_800, total: 28_800 });
  });
  it('aplica el descuento antes del IVA', () => {
    expect(reglas.calcularTotales([{ cantidad: 1, precio: 100_000, iva: 19 }], 10)).toEqual({ subtotal: 100_000, descuento: 10_000, iva: 17_100, total: 107_100 });
  });
  it('redondea a pesos enteros', () => {
    expect(reglas.calcularTotales([{ cantidad: 1, precio: 333, iva: 19 }], 5)).toEqual({ subtotal: 333, descuento: 17, iva: 60, total: 376 });
  });
  it('da cero con descuento total o sin líneas', () => {
    expect(reglas.calcularTotales([{ cantidad: 3, precio: 100, iva: 19 }], 100).total).toBe(0);
    expect(reglas.calcularTotales([]).total).toBe(0);
  });
});

describe('puedeCambiar', () => {
  const estados = Object.keys(reglas.NOMBRE_ESTADO);
  const validas = ['pendiente>en_preparacion', 'pendiente>cancelado', 'en_preparacion>listo', 'en_preparacion>cancelado', 'listo>en_ruta', 'listo>cancelado', 'en_ruta>entregado', 'en_ruta>fallido', 'en_ruta>listo', 'fallido>listo', 'fallido>cancelado'];
  it.each(estados.flatMap((a) => estados.map((b) => [a, b])))('%s → %s', (a, b) => {
    expect(reglas.puedeCambiar(a, b)).toBe(validas.includes(`${a}>${b}`));
  });
  it('rechaza un estado inexistente', () => expect(reglas.puedeCambiar('otro', 'listo')).toBe(false));
});

describe('validaciones', () => {
  it.each([-1, 1.5, 'abc', '', null, undefined, NaN, Infinity, true, 2e9])('entero rechaza %s', (valor) => {
    expect(() => reglas.entero(valor, 'Campo')).toThrow('Campo debe ser un número entero');
  });
  it('entero acepta los límites y texto numérico', () => {
    expect([reglas.entero(0, 'x'), reglas.entero('15', 'x'), reglas.entero(1_000_000_000, 'x')]).toEqual([0, 15, 1_000_000_000]);
  });
  it.each(['', 'sin-arroba', 'a@b', 'a b@c.co', null, {}])('correo rechaza %s', (valor) => {
    expect(() => reglas.correo(valor)).toThrow();
  });
  it('correo normaliza', () => expect(reglas.correo('  Ana@Tienda.CO ')).toBe('ana@tienda.co'));
  it.each(['Corta1', 'sololetras', '12345678', null, 'a1'.repeat(65)])('clave rechaza %s', (valor) => {
    expect(() => reglas.clave(valor)).toThrow('contraseña');
  });
  it('texto limita la longitud', () => {
    expect(() => reglas.texto('abcd', 'Campo', { max: 3 })).toThrow('máximo 3');
    expect(() => reglas.texto('a', 'Campo', { min: 2 })).toThrow('al menos 2');
  });
});
