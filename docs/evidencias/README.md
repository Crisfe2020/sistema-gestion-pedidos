# Evidencias de pruebas

| Nivel | Qué comprueba | Resultado |
| --- | --- | --- |
| Unitarias e integración | Reglas, seguridad, casos de uso en ambos almacenes y API HTTP | [`junit-unitarias-integracion.xml`](junit-unitarias-integracion.xml) |
| Extremo a extremo | Web, web en tamaño de teléfono, aplicación de escritorio y un día de reparto con empresa, repartidor y cliente a la vez | [`junit-e2e.xml`](junit-e2e.xml) |
| APK 2.1 en emulador | Android 15: actualizar desde la 1.0, trabajar sin servidor, GPS y notificación con la pantalla bloqueada, foto con la cámara, trabajo sin señal y fin de la jornada | [`android.txt`](android.txt) |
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

| Ruta en el mapa | Nadie recibe | Evidencia en la empresa |
| --- | --- | --- |
| ![Mapa de la ruta](capturas/repartidor-06-mapa.png) | ![Foto obligatoria](capturas/repartidor-07-nadie-recibe.png) | ![Evidencia en el pedido](capturas/despacho-05-evidencia.png) |

En estas pruebas automáticas la foto es una imagen cualquiera, no la de una puerta real.

## Escritorio

| Panel | Detalle de un pedido |
| --- | --- |
| ![Panel de escritorio](capturas/escritorio-02-panel.png) | ![Detalle de escritorio](capturas/escritorio-01-detalle.png) |

## Android

| Jornada | En ruta | Notificación | Sin conexión |
| --- | --- | --- | --- |
| ![Jornada](capturas/android-03-jornada.png) | ![Ruta](capturas/android-04-ruta.png) | ![Notificación de una parada nueva](capturas/android-05-notificacion.png) | ![Cambios guardados sin conexión](capturas/android-06-sin-conexion.png) |

Las demás capturas están en [`capturas/`](capturas).
