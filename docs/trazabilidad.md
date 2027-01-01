# Matriz de trazabilidad

Relaciona cada requerimiento con el código que lo implementa y la prueba que lo verifica, como pide ISO/IEC/IEEE 29119. Corresponde a la web y a la aplicación Android 2.1.

- **Cumple:** implementado y comprobado con una prueba automática.
- **Parcial:** funciona, con el límite que se indica.
- **Sin verificar:** depende de un entorno que este repositorio no controla.

Archivos de prueba: [reparto](../pruebas/unitarias/reparto.test.js), [geo](../pruebas/unitarias/geo.test.js), [servicio](../pruebas/unitarias/servicio.test.js), [api](../pruebas/integracion/api.test.js), [externos](../pruebas/integracion/externos.test.js), [jornada](../pruebas/e2e/jornada.spec.js), [android](../pruebas/e2e/android.js) y [carga](../pruebas/rendimiento/carga.js).

## Funcionales

| Id | Requerimiento | Implementación | Prueba | Estado |
| --- | --- | --- | --- | --- |
| RF-01 | Pedidos del día por estado | `pedidosDelDia`, `Despacho.jsx` | reparto, jornada | Cumple |
| RF-02 | Detalle de productos | `pedidosDelDia`, `Despacho.jsx` | reparto | Cumple |
| RF-03 | Consolidado de carga | `cargaDelDia` | reparto, jornada | Cumple |
| RF-04 | Ruta óptima | `nucleo/geo.js`, `planificarRutas` | geo, reparto, externos | Parcial: el tiempo usa velocidades típicas por hora, no el tráfico del momento |
| RF-05 | Asignar y reordenar | `crearRuta`, `editarRuta`, `Rutas.jsx` | reparto | Cumple |
| RF-06 | Mapa en vivo | `monitoreo`, `Monitoreo.jsx` | reparto, jornada | Cumple |
| RF-07 | Tablero del repartidor | `miJornada`, `Jornada.jsx` (estado en línea y mapa de la ruta) | reparto, jornada | Cumple |
| RF-08 | Hoja de ruta y contacto | `Jornada.jsx` | reparto, jornada | Cumple |
| RF-09 | Google Maps y Waze | `Jornada.jsx` | jornada (enlace de Waze) | Cumple |
| RF-10 | GPS en segundo plano | `gps.js`, `nativo.js`, `registrarPosicion` | reparto, jornada, android (pantalla bloqueada) | Cumple en la aplicación Android, mientras no se cierre desde recientes. En la web, solo con la página abierta y la pantalla encendida |
| RF-11 | Enviado, en reparto, entregado, no entregado | `actualizarParada`, `Entrega.jsx` | reparto (foto, firma y código; foto obligatoria si nadie recibe), jornada (firma, código y foto de no entrega) | Cumple |
| RF-12 | Jornada y alertas | `iniciarJornada`, `alertar`, `nativo.js` | reparto, jornada, android (notificación con pantalla bloqueada) | Cumple en la aplicación Android con la jornada iniciada y señal. En la web, la alerta aparece con la página abierta |
| RF-13 | Enlace sin registro | `verSeguimiento`, `Seguimiento.jsx` | reparto, jornada | Cumple |
| RF-14 | Línea de tiempo | `Seguimiento.jsx` | reparto, jornada | Cumple |
| RF-15 | Mapa del cliente y llegada | `Seguimiento.jsx` | reparto, jornada | Parcial: muestra ubicación, línea directa y tiempo; no dibuja el recorrido, porque revelaría otras paradas |
| RF-16 | Avisos al cliente | `notificar`, `enviarAvisos` | reparto, externos | Parcial: el envío automático necesita un proveedor en `AVISOS_URL`; sin él, la empresa envía con un clic |

Además de los requerimientos iniciales, el administrador repone existencias desde **Panel** y **Productos** (`reponerProducto`, `Reponer.jsx`; pruebas servicio e interfaz).

## No funcionales

| Id | Requerimiento | Evidencia | Estado |
| --- | --- | --- | --- |
| RNF-01 | Posición cada 5 a 15 s | Envío cada 8 s y canal en vivo; jornada comprueba que llega al cliente en menos de 15 s | Cumple |
| RNF-02 | 30 a 50 paradas en menos de 5 s | geo y carga; tiempo medido en el [reporte](metricas/REPORTE.md#rendimiento-de-la-api) | Cumple |
| RNF-03 | El cliente no ve datos ajenos | reparto busca en la respuesta los datos de los demás clientes | Cumple |
| RNF-04 | HTTPS y enlaces que expiran | Token de 256 bits que vence una hora después de la entrega (reparto) | Parcial: HTTPS lo pone el proxy del despliegue |
| RNF-05 | Permisos por rol | reparto prueba cada operación con los roles que no deben usarla | Cumple |
| RNF-06 | Diseño adaptable | Pruebas en 1366 px y 390 px sin desborde | Cumple |
| RNF-07 | Pérdida de red | `cola.js`, `sw.js`; jornada entrega, recarga sin red y sincroniza | Cumple |
| RNF-08 | Disponibilidad de 99,5 % | `/api/salud` y revisión de salud del contenedor | Sin verificar: requiere operar el servicio y medirlo |
| RNF-09 | Direcciones locales | `direcciones.js` normaliza Carrera, Calle, Diagonal y Transversal (geo) | Parcial: el buscador público encuentra la calle, pero no siempre el número (en una prueba real falló por unos 2,5 km). La persona debe marcar el punto exacto |
| RNF-10 | Botones de 48 px y contraste | jornada mide los botones del repartidor | Cumple: contraste calculado entre 6,0 y 16,6 a 1 en textos y botones principales |
| RNF-11 | Cada repartidor ve solo lo suyo | reparto intenta leer y cambiar la ruta de otro repartidor | Cumple |

## Normas

El proyecto toma prácticas de estas normas. No tiene certificación en ninguna.

| Norma | Práctica aplicada |
| --- | --- |
| ISO 9001 | Requerimientos trazados, historial de cada pedido con responsable y fecha, novedades con motivo |
| ISO/IEC 27001 | Control de acceso, sesiones revocables, mínimo de datos al cliente, ubicación borrada al terminar la jornada |
| ISO/IEC 25010 | [Métricas por característica](metricas/REPORTE.md#relación-con-isoiec-25010) |
| ISO/IEC/IEEE 29119 | Niveles de prueba, [evidencias](evidencias/README.md) y esta matriz |
