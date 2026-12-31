// Genera los PNG de escritorio y Android a partir de web/public/icono.svg.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const svg = readFileSync('web/public/icono.svg', 'utf8');
const navegador = await chromium.launch({ channel: process.env.CI ? undefined : 'msedge' });
const pagina = await navegador.newPage();

async function dibujar(lado, destino, { escala = 1, contenido = svg } = {}) {
  await pagina.setViewportSize({ width: lado, height: lado });
  await pagina.setContent(`<style>body{margin:0;height:100vh;display:grid;place-items:center}svg{width:${escala * 100}vw}</style>${contenido}`);
  writeFileSync(destino, await pagina.screenshot({ omitBackground: true }));
}

await dibujar(512, 'escritorio/icono.png');
const res = 'movil/android/app/src/main/res';
if (existsSync(res)) {
  const sinFondo = svg.replace(/<rect[^>]*>/, '');
  for (const [densidad, factor] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    const carpeta = `${res}/mipmap-${densidad}`;
    await dibujar(48 * factor, `${carpeta}/ic_launcher.png`);
    await dibujar(48 * factor, `${carpeta}/ic_launcher_round.png`);
    await dibujar(108 * factor, `${carpeta}/ic_launcher_foreground.png`, { escala: 0.62, contenido: sinFondo });
  }
}
await navegador.close();
