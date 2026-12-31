import { defineConfig } from '@playwright/test';

// En Windows usa Edge, ya instalado; en CI, el Chromium de Playwright.
const channel = process.env.CI ? undefined : 'msedge';
const entorno = { BASE_DATOS: ':memory:', GEOCODIFICADOR_URL: '' };

export default defineConfig({
  testDir: 'pruebas/e2e',
  timeout: 45_000,
  workers: 3,
  expect: { timeout: 10_000 }, // derivar una clave en el navegador tarda alrededor de un segundo
  reporter: [['list'], ['junit', { outputFile: 'docs/evidencias/junit-e2e.xml' }], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: { channel, locale: 'es-CO', timezoneId: 'America/Bogota' },
  projects: [
    { name: 'web', testMatch: 'interfaz.spec.js', use: { baseURL: 'http://127.0.0.1:3100', viewport: { width: 1366, height: 850 } } },
    { name: 'movil', testMatch: 'interfaz.spec.js', use: { baseURL: 'http://localhost:3101', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
    { name: 'reparto', testMatch: 'jornada.spec.js', use: { baseURL: 'http://127.0.0.1:3102', viewport: { width: 1366, height: 900 } } },
    { name: 'escritorio', testMatch: 'escritorio.spec.js' },
  ],
  webServer: [
    { command: 'node servidor/index.js', url: 'http://127.0.0.1:3100/api/salud', env: { ...entorno, PORT: '3100' } },
    { command: 'node servidor/index.js', url: 'http://127.0.0.1:3102/api/salud', env: { ...entorno, PORT: '3102' } },
    { command: 'vite preview web --mode dispositivo --host localhost --port 3101 --strictPort --outDir dist-local', url: 'http://localhost:3101' },
  ],
});
