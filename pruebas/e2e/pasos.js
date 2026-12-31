import { expect } from '@playwright/test';

export async function entrar(page, rol = 'administrador') {
  await page.getByRole('button', { name: `Usar ${rol}` }).click();
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Panel', level: 1 })).toBeVisible({ timeout: 20_000 });
}

export const irA = (page, seccion) => page.getByRole('navigation', { name: 'Principal' }).getByRole('link', { name: seccion }).click();

export async function crearPedido(page) {
  await irA(page, 'Pedidos');
  await page.getByRole('button', { name: 'Nuevo pedido' }).click();
  await page.getByLabel('Cliente').selectOption({ label: 'Cafetería Andina' });
  await page.getByLabel('Agregar producto').selectOption({ value: '1' });
  await page.getByLabel('Agregar producto').selectOption({ value: '5' });
  await page.getByLabel('Cantidad de Café del Huila 500 g').fill('4');
}

export const captura = (page, nombre) => page.screenshot({ path: `docs/evidencias/capturas/${nombre}.png`, animations: 'disabled' });
