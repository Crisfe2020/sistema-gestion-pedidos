import { expect, test } from '@playwright/test';
import { captura, entrar, irA } from './pasos.js';

const TELEFONO = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
const BODEGA = { latitude: 4.6352, longitude: -74.0817, accuracy: 8 };

test.setTimeout(90_000);

test('un día de reparto: empresa, repartidor y cliente en vivo', async ({ page: oficina, browser }) => {
  const errores = [];
  const abrir = async (opciones) => {
    const contexto = await browser.newContext({ ...opciones, locale: 'es-CO', timezoneId: 'America/Bogota' });
    const page = await contexto.newPage();
    page.on('pageerror', (e) => errores.push(e.message));
    return { contexto, page };
  };
  oficina.on('pageerror', (e) => errores.push(e.message));

  // La empresa ve el día, alista lo pendiente y crea la ruta.
  await oficina.goto('/');
  await entrar(oficina);
  await irA(oficina, 'Despacho');
  await expect(oficina.getByRole('link', { name: /^PED-/ })).toHaveCount(8);
  await captura(oficina, 'despacho-01-pedidos');
  await oficina.getByRole('button', { name: 'Listo (5)' }).click();
  await expect(oficina.getByRole('link', { name: /^PED-/ })).toHaveCount(5);
  await oficina.getByRole('button', { name: 'Todos' }).click();
  await oficina.getByRole('button', { name: 'Rutas', exact: true }).click();
  await oficina.getByRole('button', { name: 'Ruta manual' }).click();
  const dialogo = oficina.getByRole('dialog');
  await dialogo.getByLabel('Repartidor').selectOption({ label: 'Camilo Reparto' });
  await dialogo.getByLabel('Vehículo o placa').fill('KJT482');
  for (const numero of ['PED-00003', 'PED-00005', 'PED-00009']) await dialogo.getByLabel(new RegExp(numero)).check();
  await dialogo.getByRole('button', { name: 'Crear ruta' }).click();
  const ruta = oficina.getByRole('region', { name: 'Ruta 1', exact: true });
  await expect(ruta.getByRole('listitem')).toHaveCount(3);
  await expect(ruta.getByRole('listitem').first()).toContainText('PED-00009'); // prioritario
  await captura(oficina, 'despacho-02-rutas');
  await oficina.getByRole('button', { name: 'Lista de carga' }).click();
  await expect(oficina.getByRole('heading', { name: /KJT482/ })).toBeVisible();
  await captura(oficina, 'despacho-03-carga');

  // El repartidor inicia y sale desde el teléfono.
  const reparto = await abrir({ ...TELEFONO, geolocation: BODEGA, permissions: ['geolocation'] });
  const telefono = reparto.page;
  await telefono.goto('/');
  await entrar(telefono, 'repartidor');
  await captura(telefono, 'repartidor-01-tablero');
  await telefono.getByRole('button', { name: 'Ponerme en línea' }).click();
  await expect(telefono.getByText(/^En línea/)).toBeVisible();
  await telefono.getByRole('button', { name: 'Marcar 3 pedidos como enviados' }).click();
  const primera = telefono.getByRole('listitem', { name: /^Parada 1/ });
  await primera.getByRole('button', { name: 'En reparto' }).click();
  await expect(primera.getByRole('button', { name: 'Entregado', exact: true })).toBeVisible();
  await captura(telefono, 'repartidor-02-ruta');
  const mapa = telefono.getByRole('region', { name: 'Mapa de tu ruta' });
  await expect(mapa.locator('.pin.parada')).toHaveCount(3);
  await expect(mapa.locator('.pin.repartidor')).toBeVisible();
  await expect(mapa.locator('path')).toHaveCount(1); // la línea que une las paradas
  await expect(telefono.getByRole('link', { name: 'Navegar la ruta completa' })).toHaveAttribute('href', /destination=4\.[\d.]+,-74\.[\d.]+&waypoints=4\..*%7C4\./);
  await mapa.scrollIntoViewIfNeeded();
  await captura(telefono, 'repartidor-06-mapa');
  await expect(primera.getByRole('link', { name: 'Waze' })).toHaveAttribute('href', /waze\.com\/ul\?ll=4\./);
  const alturas = await telefono.locator('.reparto button, .reparto .boton').evaluateAll((l) => l.map((b) => b.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
  expect(Math.min(...alturas)).toBeGreaterThanOrEqual(48); // RNF-10

  // El cliente abre su enlace sin cuenta y ve al repartidor.
  await irA(oficina, 'Pedidos');
  await oficina.getByRole('link', { name: 'PED-00009' }).click();
  const enlace = await oficina.getByRole('link', { name: 'Ver como cliente' }).getAttribute('href');
  const { page: cliente } = await abrir(TELEFONO);
  await cliente.goto(enlace);
  await expect(cliente.getByRole('heading', { name: 'Tu pedido va en camino' })).toBeVisible();
  await expect(cliente.locator('.pin.repartidor')).toBeVisible();
  await captura(cliente, 'cliente-01-en-ruta');
  await expect(cliente.getByRole('navigation')).toHaveCount(0);

  // El movimiento llega al cliente sin recargar, dentro de los 15 s de RNF-01.
  const antes = await cliente.locator('.pin.repartidor').getAttribute('style');
  await reparto.contexto.setGeolocation({ ...BODEGA, latitude: 4.645 });
  await expect.poll(() => cliente.locator('.pin.repartidor').getAttribute('style'), { timeout: 15_000 }).not.toBe(antes);

  await irA(oficina, 'Monitoreo');
  await expect(oficina.getByText('0 de 3 paradas')).toBeVisible();
  await expect(oficina.getByRole('link', { name: 'Enviar por WhatsApp' }).first()).toHaveAttribute('href', /wa\.me\/57\d{10}\?text=.*seguimiento/);
  await captura(oficina, 'despacho-04-monitoreo');

  // Entrega con el código que solo conoce el cliente.
  const pin = await cliente.locator('.codigo .cifra').textContent();
  await primera.getByRole('button', { name: 'Entregado', exact: true }).click();
  await telefono.getByRole('button', { name: 'Foto', exact: true }).click();
  await telefono.getByLabel('Tomar foto').setInputFiles('docs/evidencias/capturas/web-02-panel.png');
  await expect(telefono.getByAltText('Foto de la entrega')).toHaveAttribute('src', /^data:image\/jpeg/);
  await telefono.getByRole('button', { name: 'Código', exact: true }).click();
  await telefono.getByLabel('Código de 4 dígitos del cliente').fill(pin);
  await captura(telefono, 'repartidor-03-entrega');
  await telefono.getByRole('button', { name: 'Confirmar entrega' }).click();
  await expect(cliente.getByRole('heading', { name: 'Entregamos tu pedido' })).toBeVisible();
  await captura(cliente, 'cliente-02-entregado');
  await expect(oficina.getByText('1 de 3 paradas')).toBeVisible();

  // Sin red: firma una entrega y registra una novedad; todo espera en el teléfono.
  await reparto.contexto.setOffline(true);
  const segunda = telefono.getByRole('listitem', { name: /^Parada 2/ });
  await segunda.getByRole('button', { name: 'En reparto' }).click();
  await segunda.getByRole('button', { name: 'Entregado', exact: true }).click();
  await telefono.getByRole('button', { name: 'Firma', exact: true }).click();
  const firma = await telefono.getByRole('img', { name: 'Espacio para firmar' }).boundingBox();
  await telefono.mouse.move(firma.x + 40, firma.y + 60);
  await telefono.mouse.down();
  await telefono.mouse.move(firma.x + 200, firma.y + 100, { steps: 6 });
  await telefono.mouse.up();
  await telefono.getByRole('button', { name: 'Confirmar entrega' }).click();
  const tercera = telefono.getByRole('listitem', { name: /^Parada 3/ });
  await tercera.getByRole('button', { name: 'No entregado' }).click();
  await telefono.getByLabel('Por qué no se entregó').selectOption('ausente');
  await expect(telefono.getByRole('button', { name: 'Registrar novedad' })).toBeDisabled(); // sin foto no hay evidencia
  await telefono.getByLabel('Tomar foto').setInputFiles('docs/evidencias/capturas/web-02-panel.png');
  await expect(telefono.getByAltText('Foto de la no entrega')).toBeVisible();
  await captura(telefono, 'repartidor-07-nadie-recibe');
  await telefono.getByRole('button', { name: 'Registrar novedad' }).click();
  await expect(telefono.getByText('Sin conexión')).toBeVisible();
  await expect(telefono.getByText('por enviar')).toHaveCount(2);
  await captura(telefono, 'repartidor-04-sin-conexion');
  await expect(oficina.getByText('1 de 3 paradas')).toBeVisible();

  // Aunque el teléfono descarte la pestaña, al reabrirla sin señal no se pierde nada.
  await telefono.reload();
  await expect(telefono.getByText('por enviar')).toHaveCount(2);

  await reparto.contexto.setOffline(false);
  await expect(telefono.getByText('Terminaste tus entregas de hoy.')).toBeVisible({ timeout: 20_000 });
  await telefono.getByRole('button', { name: 'Desconectarme' }).click();
  await expect(telefono.getByRole('button', { name: 'Ponerme en línea' })).toBeVisible();
  await irA(telefono, 'Historial');
  await expect(telefono.getByText('2 de 3 entregas, 1 novedad')).toBeVisible();

  await irA(oficina, 'Despacho');
  await oficina.getByRole('button', { name: 'Fallido (1)' }).click();
  await expect(oficina.getByRole('link', { name: /^PED-/ })).toHaveCount(1); // la lista ya se filtró
  await oficina.getByRole('link', { name: /^PED-/ }).click();
  await expect(oficina.getByText('No se pudo entregar. Nadie recibió el pedido')).toBeVisible();
  await expect(oficina.getByAltText('Foto de la no entrega')).toHaveAttribute('src', /^data:image\/jpeg/);
  await captura(oficina, 'despacho-05-evidencia');
  await oficina.getByRole('button', { name: 'Reprogramar' }).click();
  await oficina.getByRole('dialog').getByRole('button', { name: 'Reprogramar' }).click();
  await expect(oficina.getByText('Sin ruta asignada')).toBeVisible();
  expect(errores).toEqual([]);
});

test('el repartidor recibe una reasignación sin recargar', async ({ page: oficina, browser }) => {
  const contexto = await browser.newContext({ ...TELEFONO, locale: 'es-CO' });
  const telefono = await contexto.newPage();
  await telefono.goto('/');
  await telefono.getByLabel('Correo').fill('repartidor2@pedidos.local');
  await telefono.getByLabel('Contraseña').fill('Reparto2026');
  await telefono.getByRole('button', { name: 'Entrar' }).click();
  await expect(telefono.getByText('Todavía no tienes una ruta.')).toBeVisible();
  await oficina.goto('/');
  await entrar(oficina);
  await irA(oficina, 'Despacho');
  await oficina.getByRole('button', { name: 'Rutas', exact: true }).click();
  await oficina.getByRole('button', { name: 'Planificar rutas' }).click();
  await oficina.getByLabel('Camilo Reparto', { exact: true }).uncheck();
  await oficina.getByRole('button', { name: 'Crear rutas' }).click();
  await expect(telefono.getByRole('alert')).toContainText('ruta', { timeout: 5000 });
  await expect(telefono.getByRole('listitem', { name: /^Parada/ }).first()).toBeVisible();
  await captura(telefono, 'repartidor-05-alerta');
});
