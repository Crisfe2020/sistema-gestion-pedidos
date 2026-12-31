# Reporte de métricas

Generado con `npm run metricas` el 31 de diciembre de 2026. Todas las cifras salen de herramientas; ninguna se escribió a mano.

## Resumen frente a las metas

| Métrica | Resultado | Meta | Estado | Herramienta |
| --- | --- | --- | --- | --- |
| Pruebas unitarias y de integración | 278 de 278 | 100 % | Cumple | Vitest |
| Pruebas de extremo a extremo | 15 de 15 | 100 % | Cumple | Playwright |
| Cobertura de líneas | 99,5 % | ≥ 90 % | Cumple | V8 |
| Cobertura de ramas | 90,6 % | ≥ 85 % | Cumple | V8 |
| Complejidad ciclomática máxima | 10 | ≤ 10 | Cumple | ESLint |
| Complejidad ciclomática promedio | 1,87 | ≤ 5 | Cumple | ESLint |
| Código duplicado | 0,1 % | ≤ 3 % | Cumple | jscpd |
| Vulnerabilidades en producción | 0 | 0 | Cumple | npm audit |

La cobertura mide `nucleo/` y `servidor/`. La interfaz se comprueba con las pruebas de extremo a extremo y no entra en ese porcentaje.

Las herramientas de desarrollo suman 8 avisos (0 críticos, 1 altos, 7 moderados). No se instalan con la aplicación.

## Tamaño por módulo

| Módulo | Archivos | Líneas de código | Funciones | Complejidad promedio |
| --- | --- | --- | --- | --- |
| `nucleo` | 15 | 1479 | 319 | 2,10 |
| `servidor` | 5 | 431 | 75 | 1,63 |
| `web/src` | 25 | 2378 | 498 | 1,76 |
| `escritorio` | 1 | 47 | 9 | 1,78 |
| `pruebas` | 14 | 1443 | 311 | 1,21 |

Por cada línea del producto hay 0,33 líneas de prueba.

## Funciones más complejas

| Función | Ubicación | Complejidad |
| --- | --- | --- |
| Private method #validarPedido | `nucleo/despacho.js:140` | 10 |
| Private method #aplicarRuta | `nucleo/despacho.js:162` | 10 |
| Private method #alertarCambios | `nucleo/despacho.js:203` | 10 |
| Async method 'ejecutar' | `nucleo/servicio.js:54` | 10 |
| Function 'Pagina' | `web/src/App.jsx:48` | 10 |
| Function 'entero' | `nucleo/reglas.js:80` | 9 |
| Function 'ubicacion' | `nucleo/reglas.js:89` | 9 |
| Method 'actualizarParada' | `nucleo/reparto.js:148` | 9 |

## Rendimiento de la API

20 conexiones simultáneas durante 6 segundos por operación, con 500 pedidos ya guardados. Cliente y servidor corrieron en el mismo computador, con la base en memoria.

| Operación | Solicitudes por segundo | Mediana (ms) | p97,5 (ms) | p99 (ms) | Errores |
| --- | --- | --- | --- | --- | --- |
| Consultar productos | 1787 | 10 | 16 | 22 | 0 |
| Listar pedidos | 207 | 98 | 127 | 132 | 0 |
| Ver el panel | 103 | 197 | 230 | 230 | 0 |
| Crear pedido | 893 | 21 | 35 | 47 | 0 |
| Seguimiento del cliente | 1333 | 10 | 49 | 64 | 0 |
| Recibir una ubicación | 1107 | 16 | 39 | 57 | 0 |

Ordenar una ruta de 50 paradas tomó 639 ms, con la solicitud completa incluida (meta: menos de 5.000 ms).

## Relación con ISO/IEC 25010

| Característica | Evidencia |
| --- | --- |
| Adecuación funcional | Pruebas unitarias, de integración y de extremo a extremo de cada caso de uso |
| Eficiencia de desempeño | Prueba de carga de la API |
| Compatibilidad | Las mismas pruebas de interfaz en web y móvil, y una propia de escritorio |
| Usabilidad | Controles con nombre accesible, objetivos táctiles de 44 px (48 px o más para el repartidor) y ausencia de desborde horizontal |
| Fiabilidad | Reversión de transacciones, ventas simultáneas, trabajo sin conexión y conservación de datos al reiniciar |
| Seguridad | Contraseñas derivadas, bloqueo por intentos, permisos por rol, aislamiento entre repartidores y clientes, CORS y auditoría de dependencias |
| Mantenibilidad | Complejidad, duplicación y cobertura |
| Portabilidad | Un solo código para navegador, Windows y Android |
