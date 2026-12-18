# Simulación Transporte · CABA

Ejecutá `npm ci` y `npm run dev`. Con el servidor en `http://localhost:5173`, corré `npm test` para probar la simulación con Chromium y Playwright. Usá `npm run build` para generar la versión de producción.

## Cómo recorrer la ciudad

Movete con WASD. Arrastrá para girar y usá el botón derecho para desplazarte. Elegí una línea de subte, un tren o la T1 para encuadrar el recorrido. Hacé clic en una persona o un vehículo, o abrí **Explorar viajes cercanos**. Elegí **Seguir** para acompañar el viaje actual o **Desde el inicio** para volver a la salida. Podés pausar, cambiar la velocidad o cerrar el panel con Escape.

Las personas salen de un edificio, caminan hasta la parada o estación, esperan, viajan y caminan hasta otro edificio. En el subte también bajan al andén. Se asignan las bajadas por orden de subida. Cada vehículo redondea la demanda por salida, respeta su capacidad y se vacía en la última parada.

## Geografía y transporte

La simulación cubre los [48 barrios de CABA](https://data.buenosaires.gob.ar/dataset/barrios). Cada unidad equivale a 100 metros desde el Obelisco. Los autos y peatones recorren tramos del [callejero](https://data.buenosaires.gob.ar/dataset/calles). Los giros, semáforos y sentidos únicos quedan fuera del modelo. Los colectivos usan 31 avenidas y números internos. El subte une [estaciones de SBASE](https://data.buenosaires.gob.ar/dataset/subte-estaciones) a 25 metros de profundidad ilustrativa.

El [recorrido de la T1](https://documentosboletinoficial.buenosaires.gob.ar/publico/PE-RES-MMIGC-SECT-204-26-ANX-1.pdf) se aproxima con calles de la ida, compartidas por ambos sentidos y con paradas estimadas. Los [datos ferroviarios de la Ciudad](https://data.buenosaires.gob.ar/dataset/estaciones-ferrocarril) aportan estaciones y vías. Se simulan los tramos urbanos del Sarmiento, San Martín, Mitre (Tigre, Bartolomé Mitre y José León Suárez), Roca, Urquiza, Belgrano Norte y Belgrano Sur. Para el Urquiza y el Belgrano Norte se interpolan los trayectos entre estaciones. Los servicios invierten la marcha en la última estación representada.

El [relevamiento de tejido urbano de 2021](https://data.buenosaires.gob.ar/dataset/tejido-urbano) se muestrea cada 2 metros para ubicar 92.330 secciones alineadas con las fachadas. Se unen las secciones consecutivas de la misma vereda con igual ancho, altura, profundidad y retiro, siempre que coincida su orientación y el espacio corresponda al margen de muestreo de 1,2 m (con 10 cm de tolerancia). Quedan 76.818 volúmenes y se mantienen los accesos originales. La escala vertical se exagera 2,4 veces. Se infieren entradas y garajes y se omiten algunos edificios interiores. Los [espacios verdes](https://data.buenosaires.gob.ar/dataset/espacios-verdes) se recortan al límite de la ciudad. Los árboles, cordones, anchos de calle y marcas viales son ilustrativos.

## Demanda en días hábiles

Los [molinetes del subte](https://data.buenosaires.gob.ar/dataset/subte-viajes-molinetes) registraron un promedio de 743.447,15 ingresos en 20 días hábiles de octubre de 2024. Se suma pax_TOTAL por estación cada 15 minutos y se excluyen los días 11, 30 y 31. Las bajadas se estiman con la demanda del pico opuesto y el tiempo de viaje dentro de cada línea. No se incluyen combinaciones.

El [informe del OMSV, página 32](https://static.buenosaires.gob.ar/sites/default/files/2025-04/Informe%20Movilidad%20OMSV%20marzo%202025.pdf#page=32) informa 883.000 transacciones diarias en promedio para las 31 líneas porteñas ese mes. Se distribuyen por longitud del corredor según el perfil horario del subte, con una base nocturna y bajadas estimadas 30 minutos después.

El panel suma la demanda de las capas y líneas activas cada 15 minutos en toda la ciudad. Para Trambús y trenes se estima la demanda con el perfil horario del subte, la oferta de plazas y mayor peso en cabeceras. Las bajadas se desplazan un intervalo dentro del horario simulado. Los horarios y las capacidades son supuestos, sin datos en vivo.

| Medio | Capacidad | Intervalo aproximado |
| --- | ---: | ---: |
| Auto | 5 | — |
| Colectivo | 80 | 4,4 min |
| Subte | 1.000 | 3,1 min |
| Trambús | 120 | 6 min |
| Tren | 1.500 | 12 min |

## Rendimiento

El mapa de calor combina la [densidad por comuna del censo 2022](https://www.estadisticaciudad.gob.ar/eyc/wp-content/uploads/2024/07/ir_2024_1877.pdf#page=7), el tipo de calle, la hora, la cercanía a estaciones y los peatones simulados. Representa actividad relativa. Un proceso en segundo plano calcula celdas de 100 metros por minuto simulado y entrega una textura de 64 KiB. Solo queda pendiente el último minuto solicitado.

La cámara filtra lo que queda fuera de pantalla. Al alejarte, primero desaparecen los peatones y después disminuyen los autos, colectivos y unidades de Trambús. Los trenes siguen visibles. Los edificios se desvanecen a distintas distancias según su altura y posición. La profundidad permite atenuar los objetos ocultos. Ejecutá `node horizon.mjs` para revisar la vista a nivel de calle y `node heat-bench.mjs` para comparar 30 cambios de minuto con y sin mapa de calor.

## Regenerar los datos

Desde este directorio, con Python, NumPy, Shapely 2, Pillow y pyshp 3 instalados, ejecutá los siguientes comandos. El generador de la T1 usa los índices del archivo de calles incluido.

```sh
curl -fL https://data.buenosaires.gob.ar/dataset/barrios/resource/1c3d185b-fdc9-474b-b41b-9bd960a3806e/download -o /tmp/barrios.geojson
curl -fL https://data.buenosaires.gob.ar/dataset/subte-viajes-molinetes/resource/9faf4137-63c9-4f15-848c-248c166b54ea/download -o /tmp/molinetes.zip
python3 prepare.py /tmp/barrios.geojson /tmp/molinetes.zip
curl -fL https://data.buenosaires.gob.ar/dataset/calles/resource/2941f731-0a2e-4391-b8c9-a2912a80c081/download -o /tmp/callejero.geojson
python3 streets.py /tmp/callejero.geojson /tmp/barrios.geojson
curl -fL https://data.buenosaires.gob.ar/dataset/espacios-verdes/resource/2a9af960-02a3-44bb-b57e-0a8295f6e0e2/download -o /tmp/parks.geojson
python3 parks.py /tmp/parks.geojson
curl -fL https://data.buenosaires.gob.ar/dataset/tejido-urbano/resource/3db0ef7b-5353-4c4d-ae2c-fb1ffdba8f35/download -o /tmp/tejido.zip
unzip -o /tmp/tejido.zip -d /tmp
python3 buildings.py /tmp/tejido/tejido /tmp/ba-heights.png
curl -fL https://data.buenosaires.gob.ar/dataset/estaciones-ferrocarril/resource/78bcd320-544f-453c-ac15-110571855a8c/download -o /tmp/stations.geojson
curl -fL https://data.buenosaires.gob.ar/dataset/estaciones-ferrocarril/resource/9cee92af-2404-4c7f-a33c-ee370cfae8de/download -o /tmp/tracks.geojson
python3 services.py
```

En las paradas de colectivos, Trambús y subte, las filas se dibujan en grupos de dos a seis personas con una textura compartida de frente a la cámara. Hacé clic en el grupo para seguir a uno de los pasajeros. Los viajes y la ocupación se calculan por persona. Quienes caminan, suben, bajan o están seleccionados se dibujan por separado. Se excluyen del dibujo las áreas tapadas por los paneles opacos fijos.

### Medición de fluidez

Con el servidor de desarrollo abierto, ejecutá `node frame-bench.mjs`. La prueba recorre la vista general, el Obelisco, un desplazamiento con W y el mapa de calor. Informa la mediana y el percentil 95 del intervalo entre cuadros y del tiempo de JavaScript en milisegundos, además de las llamadas de dibujo por cuadro. Chromium usa SwiftShader a 1280 × 800. La carga del equipo afecta los tiempos.

Con la cámara quieta se reutilizan el terreno, su profundidad y la composición de recorridos y estaciones. Cambiar un filtro vuelve a generar la composición. Si la cámara se sigue moviendo y el intervalo entre cuadros supera 32 ms, se dibuja el terreno al 68 % de resolución por eje hasta que se detiene. Los controles y nombres de calles conservan su resolución. A distancia, cada peatón visible se representa con un punto. De cerca se ven el cuerpo y la cabeza, que se desplazan juntos sin animación de pasos.

### Recorte de cámara

Al cambiar la cámara, se descartan las zonas fuera del área visible y se revisan los segmentos de calles, vías, límites y triángulos de parques que quedan en los bordes. Se conservan los elementos que pueden cruzar la imagen aunque sus vértices estén afuera. Las estaciones se filtran por separado. Los recorridos de autos y peatones se agrupan por zona para evitar revisar uno por uno los que quedan lejos de la vista. Los totales de pasajeros siguen incluyendo toda la ciudad según las capas activas.

Con el servidor de desarrollo abierto, ejecutá `node camera-bench.mjs` para medir las llamadas de dibujo, los triángulos y los segmentos enviados a WebGL en tres niveles de acercamiento. La prueba también gira la cámara y comprueba que al volver al centro se recuperen los segmentos originales.

## Publicación en el VPS

El portfolio carga la ficha de `projects/simulacion-transporte`. La aplicación se compila por separado en `apps/simulacion-transporte`. Para volver a desplegarla desde esta carpeta, ejecutá `npm ci` y `./publish.sh`. El script usa SSH y rsync con la clave indicada por `VPS_KEY` o, por defecto, `~/.ssh/github_deploy`. Solo publica los archivos de producción en `/var/www/simulacion-transporte`. Los archivos de configuración van en `/etc/simulacion-transporte`.

El registro A de `simulacion-transporte.csyanzon.ar` debe apuntar a `147.93.147.231` con o sin el proxy de Cloudflare. El temporizador de systemd `simulacion-transporte-https.timer` verifica cada 15 minutos que la ruta pública de validación HTTP llegue al VPS hasta que Certbot emite el certificado y Nginx activa HTTPS. Después se desactiva y la renovación queda a cargo de `certbot.timer`. Para revisar la activación, ejecutá `journalctl -u simulacion-transporte-https.service` en el VPS.
