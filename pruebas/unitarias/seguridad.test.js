import { expect, it } from 'vitest';
import { cifrarClave, huella, nuevoToken, verificarClave } from '../../nucleo/seguridad.js';

it('cifra con sal única y costo alto, y verifica', async () => {
  const [a, b] = await Promise.all([cifrarClave('Clave2026'), cifrarClave('Clave2026')]);
  expect(a).toMatch(/^pbkdf2\$210000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
  expect(a).not.toBe(b);
  expect(await verificarClave('Clave2026', a)).toBe(true);
  expect(await verificarClave('clave2026', a)).toBe(false);
});

it('genera tokens de 256 bits y huellas SHA-256', async () => {
  expect(nuevoToken()).toMatch(/^[0-9a-f]{64}$/);
  expect(nuevoToken()).not.toBe(nuevoToken());
  expect(await huella('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});
