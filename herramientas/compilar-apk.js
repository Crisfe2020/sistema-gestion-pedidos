import { spawnSync } from 'node:child_process';
import { copyFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const windows = process.platform === 'win32';
const carpeta = resolve('movil/android');
const gradle = windows ? `"${resolve(carpeta, 'gradlew.bat')}"` : './gradlew';
const { status } = spawnSync(gradle, ['assembleDebug', '--no-daemon'], {
  cwd: carpeta, stdio: 'inherit', shell: windows,
});
if (status !== 0) process.exit(1);
const { version } = JSON.parse(readFileSync('movil/package.json', 'utf8'));
copyFileSync('movil/android/app/build/outputs/apk/debug/app-debug.apk', `ejecutables/GestionPedidos-${version}.apk`);
