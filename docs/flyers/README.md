# Flyers

Fuente editable: los `.html` de esta carpeta (los `.pdf` se generan imprimiendo desde Chrome: Carta, sin márgenes, con gráficos de fondo).

Para mostrarlos en producción se sirven copiados en `public/flyers/` (URL `/flyers`, sin enlaces desde la app y con `X-Robots-Tag: noindex`, ver `next.config.ts`). Al cambiar los flyers, vuelve a copiar los `.html` y `.pdf` a esa carpeta; el `index.html` de allí es el menú con los dos flyers.

Los generales (`multi-pos-flyers*.html`) se editan a mano en las dos carpetas.

## Flyers por giro

Ferreterías, papelerías, comida rápida, restaurantes, cafeterías y neverías, estéticas y barberías, autolavados, talleres mecánicos, lavanderías, renta de brincolines y mobiliario, y ropa y calzado: un flyer visual y uno detallado por giro (tres hojas: administrativa, operativa y portal), en `public/flyers/giros/` (`/flyers/giros/<giro>-visual.html` y `-detalle.html`, con su PDF).

No se editan a mano: el contenido está en `scripts/flyers/giros.mjs` y se regeneran (HTML, PDF y el menú `public/flyers/index.html`) con `node scripts/flyers/build.mjs`, que además avisa si alguna hoja se desborda. Solo se promete lo que el sistema hace en el tipo de negocio de cada giro.

Los `flyer-autolavado.*` y `flyer-barberia-estetica.*` de esta carpeta son la primera versión de dos hojas; los vigentes son los de `public/flyers/giros/`.
