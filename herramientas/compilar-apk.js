import { spawnSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { resolve } from 'node:path';

const windows = process.platform === 'win32';
const carpeta = resolve('movil/android');
const gradle = windows ? `"${resolve(carpeta, 'gradlew.bat')}"` : './gradlew';
const { status } = spawnSync(gradle, ['assembleDebug', '--no-daemon'], {
  cwd: carpeta, stdio: 'inherit', shell: windows,
});
if (status !== 0) process.exit(1);
copyFileSync('movil/android/app/build/outputs/apk/debug/app-debug.apk', 'ejecutables/GestionPedidos-1.0.0.apk');
