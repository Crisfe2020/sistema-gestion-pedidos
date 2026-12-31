// Convierte docs/uml/*.puml en PNG. Requiere Java 17+ y PLANTUML_JAR con la ruta de plantuml.jar.
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const { JAVA_HOME, PLANTUML_JAR } = process.env;
if (!PLANTUML_JAR) {
  console.error('Define PLANTUML_JAR con la ruta de plantuml.jar (https://plantuml.com/es/download).');
  process.exit(1);
}
const java = JAVA_HOME ? join(JAVA_HOME, 'bin', 'java') : 'java';
const { status } = spawnSync(java, ['-Djava.awt.headless=true', '-jar', PLANTUML_JAR, '-charset', 'UTF-8', '-Sdpi=130', '-tpng', 'docs/uml/*.puml'], { stdio: 'inherit' });
process.exit(status ?? 1);
