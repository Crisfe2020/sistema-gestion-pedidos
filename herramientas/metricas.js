// Mide el código y reúne los resultados de pruebas en docs/metricas/REPORTE.md.
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { relative } from 'node:path';
import { ESLint } from 'eslint';

const json = (ruta) => (existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) : null);
const promedio = (lista) => lista.reduce((a, b) => a + b, 0) / (lista.length || 1);
const n = (valor, decimales = 1) => valor.toFixed(decimales).replace('.', ',');
const tabla = (cabeza, filas) => [cabeza, cabeza.map(() => '---'), ...filas].map((f) => `| ${f.join(' | ')} |`).join('\n');
const MODULOS = ['nucleo', 'servidor', 'web/src', 'escritorio', 'pruebas'];

/** ESLint con umbral 0 informa la complejidad ciclomática de cada función. */
async function complejidades() {
  const eslint = new ESLint({ overrideConfig: { rules: { complexity: ['warn', 0] } } });
  const resultados = await eslint.lintFiles(MODULOS);
  return resultados.map(({ filePath, messages, source }) => ({
    archivo: relative(process.cwd(), filePath).replaceAll('\\', '/'),
    lineas: (source ?? readFileSync(filePath, 'utf8')).split('\n').filter((l) => l.trim() && !/^\s*(\/\/|\/?\*)/.test(l)).length,
    funciones: messages.filter((m) => m.ruleId === 'complexity').map((m) => ({ nombre: m.message.split(' has a complexity')[0], linea: m.line, valor: Number(m.message.match(/complexity of (\d+)/)[1]) })),
  }));
}

function duplicacion() {
  execSync('npx jscpd nucleo servidor web/src escritorio/principal.js --reporters json --output test-results/jscpd --silent', { stdio: 'ignore' });
  return json('test-results/jscpd/jscpd-report.json').statistics.total.percentage;
}

function vulnerabilidades(opciones) {
  let salida;
  try {
    salida = execSync(`npm audit --json ${opciones}`, { stdio: ['ignore', 'pipe', 'ignore'] });
  } catch (error) {
    salida = error.stdout; // npm audit termina con error cuando encuentra avisos
  }
  return JSON.parse(salida).metadata.vulnerabilities;
}

const archivos = await complejidades();
const producto = archivos.filter((a) => !a.archivo.startsWith('pruebas'));
const funciones = producto.flatMap((a) => a.funciones.map((f) => ({ ...f, archivo: a.archivo })));
const maxima = Math.max(...funciones.map((f) => f.valor));
const cobertura = json('coverage/coverage-summary.json').total;
const unitarias = json('coverage/resultados.json');
const e2e = json('test-results/e2e.json');
const carga = json('docs/metricas/rendimiento.json');
const duplicado = duplicacion();
const deProduccion = vulnerabilidades('--omit=dev').total;
const todas = vulnerabilidades('');
const cumple = (condicion) => (condicion ? 'Cumple' : '**No cumple**');
const lineasDe = (lista) => lista.reduce((suma, a) => suma + a.lineas, 0);

const reporte = `# Reporte de métricas

Generado con \`npm run metricas\` el ${new Date().toLocaleDateString('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' })}. Todas las cifras salen de herramientas; ninguna se escribió a mano.

## Resumen frente a las metas

${tabla(['Métrica', 'Resultado', 'Meta', 'Estado', 'Herramienta'], [
  ['Pruebas unitarias y de integración', `${unitarias.numPassedTests} de ${unitarias.numTotalTests}`, '100 %', cumple(unitarias.success), 'Vitest'],
  ['Pruebas de extremo a extremo', `${e2e.stats.expected} de ${e2e.stats.expected + e2e.stats.unexpected + e2e.stats.flaky}`, '100 %', cumple(!e2e.stats.unexpected && !e2e.stats.flaky), 'Playwright'],
  ['Cobertura de líneas', `${n(cobertura.lines.pct)} %`, '≥ 90 %', cumple(cobertura.lines.pct >= 90), 'V8'],
  ['Cobertura de ramas', `${n(cobertura.branches.pct)} %`, '≥ 85 %', cumple(cobertura.branches.pct >= 85), 'V8'],
  ['Complejidad ciclomática máxima', maxima, '≤ 10', cumple(maxima <= 10), 'ESLint'],
  ['Complejidad ciclomática promedio', n(promedio(funciones.map((f) => f.valor)), 2), '≤ 5', cumple(promedio(funciones.map((f) => f.valor)) <= 5), 'ESLint'],
  ['Código duplicado', `${n(duplicado)} %`, '≤ 3 %', cumple(duplicado <= 3), 'jscpd'],
  ['Vulnerabilidades en producción', deProduccion, '0', cumple(deProduccion === 0), 'npm audit'],
])}

La cobertura mide \`nucleo/\` y \`servidor/\`. La interfaz se comprueba con las pruebas de extremo a extremo y no entra en ese porcentaje.

Las herramientas de desarrollo suman ${todas.total} avisos (${todas.critical} críticos, ${todas.high} altos, ${todas.moderate} moderados). No se instalan con la aplicación.

## Tamaño por módulo

${tabla(['Módulo', 'Archivos', 'Líneas de código', 'Funciones', 'Complejidad promedio'], MODULOS.map((modulo) => {
  const propios = archivos.filter((a) => a.archivo.startsWith(modulo));
  const valores = propios.flatMap((a) => a.funciones.map((f) => f.valor));
  return [`\`${modulo}\``, propios.length, lineasDe(propios), valores.length, n(promedio(valores), 2)];
}))}

Por cada línea del producto hay ${n(lineasDe(archivos.filter((a) => a.archivo.startsWith('pruebas'))) / lineasDe(producto), 2)} líneas de prueba.

## Funciones más complejas

${tabla(['Función', 'Ubicación', 'Complejidad'], funciones.sort((a, b) => b.valor - a.valor).slice(0, 8).map((f) => [f.nombre, `\`${f.archivo}:${f.linea}\``, f.valor]))}

## Rendimiento de la API

${carga.conexiones} conexiones simultáneas durante ${carga.segundos} segundos por operación, con ${carga.pedidosPrevios} pedidos ya guardados. Cliente y servidor corrieron en el mismo computador, con la base en memoria.

${tabla(['Operación', 'Solicitudes por segundo', 'Mediana (ms)', 'p97,5 (ms)', 'p99 (ms)', 'Errores'], carga.resultados.map((r) => [r.nombre, r.porSegundo, r.p50, r.p97_5, r.p99, r.errores]))}

Ordenar una ruta de ${carga.optimizacion.paradas} paradas tomó ${carga.optimizacion.ms} ms, con la solicitud completa incluida (meta: menos de 5.000 ms).

## Relación con ISO/IEC 25010

${tabla(['Característica', 'Evidencia'], [
  ['Adecuación funcional', 'Pruebas unitarias, de integración y de extremo a extremo de cada caso de uso'],
  ['Eficiencia de desempeño', 'Prueba de carga de la API'],
  ['Compatibilidad', 'Las mismas pruebas de interfaz en web y móvil, y una propia de escritorio'],
  ['Usabilidad', 'Controles con nombre accesible, objetivos táctiles de 44 px (48 px o más para el repartidor) y ausencia de desborde horizontal'],
  ['Fiabilidad', 'Reversión de transacciones, ventas simultáneas, trabajo sin conexión y conservación de datos al reiniciar'],
  ['Seguridad', 'Contraseñas derivadas, bloqueo por intentos, permisos por rol, aislamiento entre repartidores y clientes, CORS y auditoría de dependencias'],
  ['Mantenibilidad', 'Complejidad, duplicación y cobertura'],
  ['Portabilidad', 'Un solo código para navegador, Windows y Android'],
])}
`;
mkdirSync('docs/metricas', { recursive: true });
writeFileSync('docs/metricas/REPORTE.md', reporte);
console.log(reporte);
