# Sistema de Gestión de Pedidos

[![Integración continua](https://github.com/Crisfe2020/sistema-gestion-pedidos/actions/workflows/ci.yml/badge.svg)](https://github.com/Crisfe2020/sistema-gestion-pedidos/actions/workflows/ci.yml)

Registra clientes, productos y pedidos, planifica las rutas de reparto y sigue cada pedido hasta su entrega. En la web hay tres vistas:

- **Empresa:** pedidos del día, lista de carga, rutas optimizadas, mapa en vivo y avisos a clientes.
- **Repartidor:** jornada, hoja de ruta, navegación, prueba de entrega y trabajo sin señal.
- **Cliente final:** seguimiento en vivo con un enlace único, sin registrarse.

Funciona en tres entornos con el mismo código de negocio:

| Entorno | Tecnología | Dónde guarda los datos |
| --- | --- | --- |
| Web | React, Express | SQLite en el servidor |
| Escritorio (Windows) | Electron | SQLite en el computador |
| Móvil (Android 8 o superior) | Capacitor | En el teléfono |

> La aplicación Android es la versión 2.2, con el módulo de reparto. El instalador de Windows sigue en la 1.0, anterior a ese módulo: para usarlo en el computador, abre la web.

Cada entorno funciona por separado y sin internet. Para compartir los datos, abre **Ajustes > Conexión** en el escritorio o el móvil y escribe la dirección del servidor web.

## Contenido del repositorio

| Entregable | Ubicación |
| --- | --- |
| Código web | [`web/`](web) y [`servidor/`](servidor) |
| Código de escritorio | [`escritorio/`](escritorio) |
| Código móvil | [`movil/`](movil) |
| Reglas de negocio compartidas | [`nucleo/`](nucleo) |
| Ejecutables e instaladores | [`ejecutables/`](ejecutables) |
| Diagramas UML | [`docs/uml/`](docs/uml) |
| Evidencias de pruebas | [`docs/evidencias/`](docs/evidencias) |
| Trazabilidad de requerimientos | [`docs/trazabilidad.md`](docs/trazabilidad.md) |
| Reporte de métricas | [`docs/metricas/REPORTE.md`](docs/metricas/REPORTE.md) |
| Integración y despliegue continuos | [`.github/workflows/`](.github/workflows) |

## Cuentas de demostración

| Rol | Correo | Contraseña |
| --- | --- | --- |
| Administrador | `admin@pedidos.local` | `Admin2026` |
| Vendedor | `ventas@pedidos.local` | `Ventas2026` |
| Repartidor | `repartidor@pedidos.local` | `Reparto2026` |
| Repartidor | `repartidor2@pedidos.local` | `Reparto2026` |

El vendedor gestiona pedidos y clientes, y consulta el despacho. El administrador, además, planifica rutas, gestiona productos y usuarios y elimina clientes. El repartidor solo ve su propia jornada. Estas cuentas y los datos de ejemplo no se crean en producción.

## Instalar los ejecutables

Los ejecutables se guardan con Git LFS. Descárgalos desde la página del repositorio, o ejecuta `git lfs install` antes de clonar.

**Windows:** abre `ejecutables/GestionPedidos-Instalador-1.0.0.exe`. El instalador no tiene firma digital, y eso tiene dos efectos posibles:

- **SmartScreen** muestra un aviso: elige **Más información > Ejecutar de todas formas**.
- **Smart App Control**, si está activo, lo bloquea sin dar esa opción. En ese equipo usa la versión desde el código con `npm run escritorio`. La solución definitiva es firmar el instalador con un certificado.

**Android:** copia `ejecutables/GestionPedidos-2.2.0.apk` al teléfono, ábrelo y permite instalar aplicaciones de ese origen. Si ya tenías la 1.0, la actualiza y conserva sus pedidos. Es una compilación de depuración, pensada para evaluar la aplicación y no para publicarla en Google Play.

## Ejecutar desde el código

Necesitas [Node.js 24](https://nodejs.org) o superior.

```bash
git clone https://github.com/Crisfe2020/sistema-gestion-pedidos.git
cd sistema-gestion-pedidos
npm ci
npm run build:web
npm start
```

Abre <http://localhost:3000>. La base de datos se crea en `datos/pedidos.db`.

Si PowerShell responde que la ejecución de scripts está deshabilitada, escribe `npm.cmd` en lugar de `npm`.

### Probar el reparto completo

1. Entra como administrador. En **Despacho > Rutas**, elige **Planificar rutas**.
2. En otra ventana privada entra como repartidor, elige **Ponerme en línea** y marca los pedidos como enviados. El mapa muestra tu ruta.
3. Como administrador abre un pedido en ruta y elige **Ver como cliente**.
4. Marca la parada **En reparto** y luego **Entregado**, con el código que muestra la vista del cliente. Si nadie recibe, elige **No entregado** y toma la foto: la empresa la ve en el pedido. Las tres ventanas se actualizan solas.

### Usar el teléfono del repartidor

La aplicación abre con datos de ejemplo guardados en el teléfono. Para trabajar con los pedidos de la empresa, conéctala al servidor:

1. Conecta el computador y el teléfono a la misma red Wi-Fi.
2. En el computador ejecuta `npm run start:red`. Si Windows pregunta, permite el acceso en redes privadas. La consola muestra la dirección, por ejemplo `http://192.168.1.20:3000`.
3. En la aplicación abre **Configurar conexión**, elige el servidor y escribe esa dirección.
4. Entra como repartidor, elige **Ponerme en línea** y permite la ubicación y las notificaciones.

La ubicación se sigue enviando con la pantalla bloqueada, y los cambios de ruta llegan como notificación. Con `start:red` cualquiera en esa red puede abrir el sistema y usar las cuentas de demostración: hazlo solo en una red de confianza.

Para programar con recarga automática usa `npm run dev` y abre <http://localhost:5173>.

### Escritorio

```bash
npm run escritorio         # abre la aplicación
npm run build:escritorio   # genera el instalador en escritorio/salida/
```

Si aparece `EBUSY` sobre `app.asar`, Visual Studio Code tiene abierto el resultado anterior: ciérralo y repite.

### Móvil

Necesitas JDK 21 y el SDK de Android, con las variables `JAVA_HOME` y `ANDROID_HOME`.

```bash
npm run build:movil        # genera ejecutables/GestionPedidos-2.2.0.apk
```

## Desplegar en la web

**Demostración en GitHub Pages.** El flujo `pages.yml` publica la aplicación en cada cambio de la rama principal. Requiere elegir una vez **Settings > Pages > Source: GitHub Actions**. Es la versión sin servidor: cada visitante guarda sus propios datos en el navegador.

**Servidor con base de datos.** El `Dockerfile` sirve en cualquier plataforma de contenedores:

```bash
docker build -t pedidos .
docker run -p 3000:3000 -v pedidos:/datos \
  -e ADMIN_CORREO=admin@miempresa.com -e ADMIN_CLAVE=UnaClaveSegura1 pedidos
```

| Variable | Uso |
| --- | --- |
| `ADMIN_CORREO`, `ADMIN_CLAVE` | Primer administrador. Obligatorias en producción |
| `PORT` | Puerto. Por defecto, 3000 |
| `BASE_DATOS` | Ruta del archivo SQLite |
| `CORS_ORIGENES` | Otros sitios web que pueden usar la API, separados por comas |
| `URL_PUBLICA` | Dirección del sitio, para los enlaces de los avisos automáticos |
| `AVISOS_URL` | Servicio que recibe cada aviso por POST y lo envía por WhatsApp, SMS o correo |
| `OSRM_URL` | Servidor [OSRM](https://project-osrm.org) para calcular las rutas por calles |
| `GEOCODIFICADOR_URL` | Servidor Nominatim. Por defecto, el público de OpenStreetMap; vacío lo desactiva |

Publica el servidor detrás de HTTPS. Las contraseñas viajan en la solicitud de ingreso, y los navegadores solo comparten la ubicación en sitios seguros.

Los servidores públicos de OpenStreetMap sirven para evaluar el sistema. Para operar a diario usa un proveedor propio de mapas y direcciones, porque su política limita el uso.

## Pruebas y métricas

```bash
npm run lint
npm test                   # unitarias e integración, con cobertura
npm run build:web && npm run build:web-local && node herramientas/empaquetar-escritorio.js
npm run test:e2e           # web, móvil y escritorio; en Windows usa Microsoft Edge
npm run test:rendimiento   # carga de la API
npm run metricas           # reúne todo en docs/metricas/REPORTE.md
node pruebas/e2e/android.js   # APK en un emulador o teléfono con depuración USB
```

## Arquitectura

La interfaz nunca toca los datos directamente: pide operaciones por nombre. [`nucleo/operaciones.js`](nucleo/operaciones.js) define ese contrato una sola vez. El servidor crea con él las rutas HTTP y el modo sin servidor ejecuta el mismo `ServicioPedidos` en el dispositivo.

![Componentes](docs/uml/06-componentes.png)

Reglas principales:

- Un pedido avanza de pendiente a en preparación, listo, en ruta y entregado. No puede saltar etapas. Si falla la entrega, se reprograma o se cancela.
- Solo el repartidor asignado registra la salida, la entrega o la novedad.
- Reponer suma las unidades recibidas a las existencias del momento. Solo lo hace el administrador.
- Si nadie recibe el pedido, la foto de evidencia es obligatoria.
- Crear un pedido descuenta existencias. Cancelarlo antes de salir, o tras una entrega fallida, las devuelve.
- Solo se editan pedidos pendientes, y al guardarlos toman los precios vigentes.
- El IVA (0, 5 o 19 %) se calcula por línea, después del descuento, en pesos enteros.

## Límites conocidos

- **GPS en segundo plano:** la web envía la ubicación mientras la página está abierta y la pantalla encendida. Con el teléfono bloqueado el navegador la suspende; para eso está la aplicación Android. En ella el envío se detiene si se cierra desde la lista de recientes, y algunos fabricantes lo limitan para ahorrar batería.
- **Notificaciones:** llegan en la aplicación Android durante la jornada. Sin jornada iniciada o sin señal no llegan, porque no se usa un servicio push.
- **Tráfico:** los tiempos se estiman con la distancia y la velocidad típica de cada hora. Con `OSRM_URL` la distancia sigue las calles, pero tampoco incluye el tráfico del momento.
- **Direcciones:** el buscador público suele ubicar la calle, pero no el número. Marca el punto exacto en el mapa al crear cada cliente.
- **Ruta en el mapa:** la línea une las paradas en orden, no dibuja las calles. **Navegar la ruta completa** la abre calle por calle en Google Maps, hasta diez paradas.
- **Avisos:** sin `AVISOS_URL`, la empresa los envía con un clic por WhatsApp o correo desde **Monitoreo**.
- **Actualización:** al abrir una base de la versión 1.0, el servidor la convierte y no se puede volver atrás. Haz antes una copia del archivo.

- Los datos del modo en dispositivo no se copian al servidor al cambiar la conexión.
- En el móvil, desinstalar la aplicación borra sus datos.
- El listado y el panel leen todos los pedidos en cada consulta. Con decenas de miles convendría filtrar en SQL.
- `node:sqlite` todavía aparece como experimental en Node.js 24 y muestra un aviso al iniciar.
