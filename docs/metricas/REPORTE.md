# Reporte de métricas

Generado con `npm run metricas` el 31 de diciembre de 2026. Todas las cifras salen de herramientas; ninguna se escribió a mano.

## Resumen frente a las metas

| Métrica | Resultado | Meta | Estado | Herramienta |
| --- | --- | --- | --- | --- |
| Pruebas unitarias y de integración | 175 de 175 | 100 % | Cumple | Vitest |
| Pruebas de extremo a extremo | 13 de 13 | 100 % | Cumple | Playwright |
| Cobertura de líneas | 100,0 % | ≥ 90 % | Cumple | V8 |
| Cobertura de ramas | 96,2 % | ≥ 85 % | Cumple | V8 |
| Complejidad ciclomática máxima | 9 | ≤ 10 | Cumple | ESLint |
| Complejidad ciclomática promedio | 1,80 | ≤ 5 | Cumple | ESLint |
| Código duplicado | 0,0 % | ≤ 3 % | Cumple | jscpd |
| Vulnerabilidades en producción | 0 | 0 | Cumple | npm audit |

La cobertura mide `nucleo/` y `servidor/`. La interfaz se comprueba con las pruebas de extremo a extremo y no entra en ese porcentaje.

Las herramientas de desarrollo suman 8 avisos (0 críticos, 1 altos, 7 moderados). No se instalan con la aplicación.

## Tamaño por módulo

| Módulo | Archivos | Líneas de código | Funciones | Complejidad promedio |
| --- | --- | --- | --- | --- |
| `nucleo` | 7 | 576 | 103 | 2,14 |
| `servidor` | 4 | 233 | 37 | 1,78 |
| `web/src` | 14 | 971 | 198 | 1,63 |
| `escritorio` | 1 | 47 | 9 | 1,78 |
| `pruebas` | 9 | 643 | 154 | 1,17 |

Por cada línea del producto hay 0,35 líneas de prueba.

## Funciones más complejas

| Función | Ubicación | Complejidad |
| --- | --- | --- |
| Function 'entero' | `nucleo/reglas.js:59` | 9 |
| Private method #armarPedido | `nucleo/servicio.js:249` | 9 |
| Function 'texto' | `nucleo/reglas.js:46` | 8 |
| Async method 'ejecutar' | `nucleo/servicio.js:29` | 8 |
| Async method 'iniciarSesion' | `nucleo/servicio.js:51` | 7 |
| Async function 'pedirJson' | `web/src/api.js:39` | 7 |
| Async function 'api' | `web/src/api.js:100` | 7 |
| Function 'PaginaPedidos' | `web/src/App.jsx:21` | 7 |

## Rendimiento de la API

20 conexiones simultáneas durante 8 segundos por operación, con 500 pedidos ya guardados. Cliente y servidor corrieron en el mismo computador, con la base en memoria.

| Operación | Solicitudes por segundo | Mediana (ms) | p97,5 (ms) | p99 (ms) | Errores |
| --- | --- | --- | --- | --- | --- |
| Consultar productos | 1552 | 12 | 19 | 23 | 0 |
| Listar pedidos | 218 | 94 | 117 | 136 | 0 |
| Ver el panel | 103 | 202 | 219 | 243 | 0 |
| Crear pedido | 975 | 19 | 31 | 39 | 0 |

## Relación con ISO/IEC 25010

| Característica | Evidencia |
| --- | --- |
| Adecuación funcional | Pruebas unitarias, de integración y de extremo a extremo de cada caso de uso |
| Eficiencia de desempeño | Prueba de carga de la API |
| Compatibilidad | Las mismas pruebas de interfaz en web y móvil, y una propia de escritorio |
| Usabilidad | Controles con nombre accesible, objetivos táctiles de 44 px y ausencia de desborde horizontal |
| Fiabilidad | Reversión de transacciones, ventas simultáneas y conservación de datos al reiniciar |
| Seguridad | Contraseñas derivadas, bloqueo por intentos, permisos por rol, CORS y auditoría de dependencias |
| Mantenibilidad | Complejidad, duplicación y cobertura |
| Portabilidad | Un solo código para navegador, Windows y Android |
