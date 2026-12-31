# Evidencias de pruebas

| Nivel | Qué comprueba | Resultado |
| --- | --- | --- |
| Unitarias e integración | Reglas, seguridad, casos de uso en ambos almacenes y API HTTP | [`junit-unitarias-integracion.xml`](junit-unitarias-integracion.xml) |
| Extremo a extremo | Web, web en tamaño de teléfono, aplicación de escritorio y un día de reparto con empresa, repartidor y cliente a la vez | [`junit-e2e.xml`](junit-e2e.xml) |
| APK 1.0 en emulador | Android 15: crear un pedido sin servidor, conservarlo al reabrir y conectarse al servidor | [`android.txt`](android.txt) |
| Carga | Seis operaciones de la API con 20 conexiones | [Reporte de métricas](../metricas/REPORTE.md#rendimiento-de-la-api) |

La prueba de escritorio ejecuta con Electron el mismo paquete que lleva el instalador. El ejecutable final no se pudo abrir en el equipo de desarrollo: Smart App Control bloquea programas sin firma digital.

Las pruebas de extremo a extremo toman las capturas al ejecutarse.

## Web

| Panel | Detalle de un pedido |
| --- | --- |
| ![Panel web](capturas/web-02-panel.png) | ![Detalle web](capturas/web-04-detalle.png) |

## Reparto

| Rutas | Monitoreo |
| --- | --- |
| ![Rutas](capturas/despacho-02-rutas.png) | ![Monitoreo](capturas/despacho-04-monitoreo.png) |

| Repartidor | Sin conexión | Cliente |
| --- | --- | --- |
| ![Tablero del repartidor](capturas/repartidor-01-tablero.png) | ![Cambios guardados sin conexión](capturas/repartidor-04-sin-conexion.png) | ![Seguimiento del cliente](capturas/cliente-01-en-ruta.png) |

## Escritorio

| Panel | Detalle de un pedido |
| --- | --- |
| ![Panel de escritorio](capturas/escritorio-02-panel.png) | ![Detalle de escritorio](capturas/escritorio-01-detalle.png) |

## Android (versión 1.0)

| Ingreso | Panel | Detalle de un pedido |
| --- | --- | --- |
| ![Ingreso](capturas/android-01-ingreso.png) | ![Panel](capturas/android-03-panel.png) | ![Detalle](capturas/android-02-detalle.png) |

Las demás capturas están en [`capturas/`](capturas).
