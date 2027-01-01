import { expect, test } from '@playwright/test';
import { captura, crearPedido, entrar, irA } from './pasos.js';

let errores;
test.beforeEach(async ({ page }) => {
  errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.goto('/');
});
test.afterEach(() => expect(errores).toEqual([]));

test('rechaza credenciales erróneas', async ({ page }, info) => {
  await captura(page, `${info.project.name}-01-ingreso`);
  await page.getByLabel('Correo').fill('nadie@pedidos.local');
  await page.getByLabel('Contraseña').fill('Equivocada1');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('El correo o la contraseña no coinciden.');
});

test('crea un pedido, lo alista y lo cancela', async ({ page }, info) => {
  const { name } = info.project;
  await entrar(page);
  await captura(page, `${name}-02-panel`);
  await crearPedido(page);
  // (4 × 28.500 × 1,05) + (38.900 × 1,19)
  await expect(page.locator('dd.total')).toHaveText(/165\.991/);
  await captura(page, `${name}-03-nuevo-pedido`);
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/PED-\d{5}/);
  await page.getByRole('button', { name: 'Iniciar preparación' }).click();
  await expect(page.getByRole('button', { name: 'Marcar como listo' })).toBeVisible();
  await captura(page, `${name}-04-detalle`);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Marcar como listo' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancelar pedido' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar pedido' }).click();
  await expect(page.getByText('Este pedido fue cancelado')).toBeVisible();
  await irA(page, 'Pedidos');
  await expect(page.getByRole('cell', { name: 'Cancelado' }).first()).toBeVisible();
  await captura(page, `${name}-05-pedidos`);
});

test('edita un pedido pendiente', async ({ page }) => {
  await entrar(page);
  await crearPedido(page);
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  await page.getByRole('button', { name: 'Editar' }).click();
  await page.getByRole('button', { name: 'Quitar Aceite de girasol 3 L' }).click();
  await page.getByLabel('Descuento (%)').fill('10');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.locator('dd.total')).toHaveText(/107\.730/);
});

test('administra clientes y productos', async ({ page }, info) => {
  await entrar(page);
  await irA(page, 'Clientes');
  await page.getByRole('button', { name: 'Nuevo cliente' }).click();
  await page.getByLabel('Nombre').fill('Droguería Central');
  await page.getByLabel('NIT o cédula').fill('800111222-3');
  await page.getByRole('button', { name: 'Guardar cliente' }).click();
  await expect(page.getByRole('cell', { name: 'Droguería Central', exact: true })).toBeVisible();
  await captura(page, `${info.project.name}-06-clientes`);
  await page.getByRole('button', { name: 'Eliminar Droguería Central' }).click();
  await page.getByRole('button', { name: 'Eliminar cliente' }).click();
  await expect(page.getByRole('cell', { name: 'Droguería Central', exact: true })).toHaveCount(0);
  await irA(page, 'Productos');
  await expect(page.getByText('6, por reponer')).toBeVisible();
  await captura(page, `${info.project.name}-07-productos`);
  // Reponer suma a lo que hay y quita el aviso, también en el panel.
  await irA(page, 'Panel');
  const fila = page.getByRole('listitem').filter({ hasText: 'Quedan 6.' });
  await fila.getByRole('button', { name: /^Reponer/ }).click();
  await page.getByLabel('Unidades que llegaron').fill('40');
  await expect(page.getByText('Hay 6. Quedarán 46.')).toBeVisible();
  await captura(page, `${info.project.name}-08-reponer`);
  await page.getByRole('button', { name: 'Sumar al inventario' }).click();
  await expect(fila).toHaveCount(0);
  await irA(page, 'Productos');
  await expect(page.locator('td[data-titulo="Existencias"]', { hasText: /^46$/ })).toBeVisible();
  await expect(page.getByText('6, por reponer')).toHaveCount(0);
});

test('el vendedor no ve la administración', async ({ page }) => {
  await entrar(page, 'vendedor');
  await expect(page.getByRole('link', { name: 'Usuarios' })).toHaveCount(0);
  await irA(page, 'Productos');
  await expect(page.getByRole('cell', { name: 'Café del Huila 500 g' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Nuevo producto' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Reponer/ })).toHaveCount(0);
  await irA(page, 'Ajustes');
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});

test('ninguna pantalla se desborda a lo ancho', async ({ page }) => {
  await entrar(page);
  for (const seccion of ['Panel', 'Pedidos', 'Despacho', 'Monitoreo', 'Clientes', 'Productos', 'Usuarios', 'Ajustes']) {
    await irA(page, seccion);
    await expect(page.getByRole('heading', { name: seccion, level: 1 })).toBeVisible();
    await expect(page.getByText('Cargando…')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), seccion).toBeLessThanOrEqual(0);
  }
});
