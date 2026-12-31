import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { _electron, expect, test } from '@playwright/test';
import { captura, crearPedido, entrar } from './pasos.js';

// APP_ESCRITORIO permite probar el ejecutable ya empaquetado en lugar del código.
const ejecutable = process.env.APP_ESCRITORIO;

test('la app de escritorio guarda los pedidos entre reinicios', async () => {
  const datos = mkdtempSync(join(tmpdir(), 'pedidos-escritorio-'));
  const abrir = async () => {
    const app = await _electron.launch({ executablePath: ejecutable, args: [...(ejecutable ? [] : ['escritorio/app']), `--user-data-dir=${datos}`] });
    return { app, page: await app.firstWindow() };
  };
  let { app, page } = await abrir();
  await entrar(page);
  await crearPedido(page);
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  await expect(page.getByRole('heading', { name: 'PED-00011' })).toBeVisible();
  await captura(page, 'escritorio-01-detalle');
  expect(await page.evaluate(() => typeof globalThis.require)).toBe('undefined');
  await app.close();

  ({ app, page } = await abrir());
  await page.getByRole('link', { name: 'PED-00011' }).waitFor();
  await captura(page, 'escritorio-02-panel');
  await app.close();
  rmSync(datos, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
});
