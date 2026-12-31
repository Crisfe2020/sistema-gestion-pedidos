import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// `--mode dispositivo` genera la versión que guarda los datos en el dispositivo (móvil y GitLab Pages).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [react()],
  define: { __MODO_LOCAL__: JSON.stringify(mode === 'dispositivo') },
  build: { outDir: mode === 'dispositivo' ? 'dist-local' : 'dist', emptyOutDir: true },
  server: { port: 5173, proxy: { '/api': 'http://127.0.0.1:3000' } },
}));
