# Diseño de la interfaz

La web, el escritorio y la app Android comparten `web/src/estilos.css`. La idea visual sale de la calle: el azul esmaltado de las placas de dirección y el amarillo de las placas de los carros.

## Colores

| Variable | Valor | Uso |
|---|---|---|
| `--azul` | `#2138cc` | Acción principal, enlaces, ventas y pedidos en ruta |
| `--noche` | `#131a4d` | Menú y filtro elegido |
| `--placa` | `#ffd01f` | Sección actual, avisos, placa del vehículo y código de entrega |
| `--fondo` | `#edf0f8` | Fondo de las páginas |
| `--tinta` | `#10163a` | Texto |
| `--verde` | `#0c6b46` | Entregado o hecho |
| `--rojo` | `#bb1f2b` | Errores, novedades y acciones que no se deshacen |

Cada estado del pedido tiene su propio color y siempre lleva el nombre escrito. El texto tiene un contraste de 5,5 a 1 o más.

## Letra y formas

- Overpass Variable, derivada de la letra de las señales de tránsito. Va incluida en la aplicación y funciona sin internet.
- Las paradas se numeran como placas de dirección: cuadro azul con borde blanco. En el mapa usan la misma forma.
- Radios: 10 px en botones y campos, 16 px en tarjetas y 20 px en ventanas y el bloque de ventas.
- No se usan sombras en las tarjetas. Solo las ventanas y los puntos del mapa las tienen.

## Reglas que no cambian

- Los botones del repartidor miden 56 px o más y tienen borde fuerte para verse al sol.
- El foco del teclado siempre se ve: azul sobre claro y amarillo sobre el menú.
- Los colores de `Mapa.jsx`, `Entrega.jsx`, `icono.svg` y los recursos de Android se cambian junto con los del CSS. `node herramientas/iconos.js` regenera los iconos.
