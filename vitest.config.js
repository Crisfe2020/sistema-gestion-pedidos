import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['pruebas/{unitarias,integracion}/**/*.test.js'],
    reporters: ['default', ['junit', { outputFile: 'docs/evidencias/junit-unitarias-integracion.xml' }], ['json', { outputFile: 'coverage/resultados.json' }]],
    coverage: {
      provider: 'v8',
      include: ['nucleo/**', 'servidor/**'],
      exclude: ['servidor/index.js'],
      reporter: ['text', 'json-summary', 'html'],
      thresholds: { lines: 90, functions: 90, branches: 85 },
    },
  },
});
