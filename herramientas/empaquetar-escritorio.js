import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

const destino = 'escritorio/app';
rmSync(destino, { recursive: true, force: true });
mkdirSync(destino, { recursive: true });
await build({
  entryPoints: ['escritorio/principal.js'], outfile: `${destino}/principal.cjs`,
  bundle: true, platform: 'node', format: 'cjs', target: 'node22', external: ['electron'], legalComments: 'linked',
});
cpSync('web/dist', `${destino}/web`, { recursive: true });
cpSync('escritorio/icono.png', `${destino}/icono.png`);
const { name, version, description, author } = JSON.parse(readFileSync('escritorio/package.json'));
writeFileSync(`${destino}/package.json`, JSON.stringify({ name, version, description, author, main: 'principal.cjs' }, null, 2));
