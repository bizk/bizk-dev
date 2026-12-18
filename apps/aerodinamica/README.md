# Túnel de viento

Desde `apps/aerodinamica`, ejecutá `npm ci` y `npm run dev`. Abrí la URL que muestra Vite en un navegador con WebGL 2. Para verificar el resultado, instalá Chromium con `npx playwright-core install chromium` y ejecutá `npm test` en otra terminal. La prueba usa `http://localhost:5173` o la variable `APP_URL`.

## Uso

Elegí carpincho, dulce de batata con queso, mate, pombero, VW Amarok o Ruca. Para usar un diseño propio, exportá la malla desde Blender como glTF 2.0 binario (.glb) sin compresión, OBJ o STL. Aplicá las transformaciones y convertí las instancias en mallas antes de exportar. Las superficies cerradas dan mejores resultados. El importador usa geometría estática y un material neutro, con límites de 30 MB, 250.000 triángulos y cuatro millones de muestras de superficie. El archivo queda en memoria en el navegador.

Arrastrá la esfera hacia la derecha para reducir el ángulo de origen y hacia abajo para aumentar la elevación. También podés escribir ambos ángulos en grados y confirmar con Enter. El origen se mide desde el norte en sentido horario, entre 0 y 360°. La elevación admite de −90 a 90°. El punto marca el origen en coordenadas del túnel y la esfera acompaña la rotación de la cámara. El Pombero está orientado hacia el viento inicial (235°, elevación 0°) y permanece fijo al modificarlo. La flecha muestra el sentido del flujo. El norte está al fondo al centrar la cámara. Cambiá la elevación para inclinar el flujo. La fluctuación modula la velocidad base con dos ondas y el visor indica el valor instantáneo. Restablecer conserva el objeto seleccionado.

La Amarok de doble cabina con caja abierta tiene proporciones aproximadas, sin año ni versión específicos. Queda de frente al viento inicial (235°). La normalización del túnel iguala el tamaño visual, por lo que no sirve para comparar fuerzas a escala real.

## Inspección de la superficie

El mapa usa la presión dinámica instantánea q = ½ ρ v², con densidad de referencia de 1,225 kg/m³ y velocidad en m/s. Para estimar el impacto directo se multiplica q por el cuadrado del coseno del ángulo con la normal de la malla. Una vista ortográfica de 1024 × 1024 desde el origen del viento identifica la primera superficie expuesta. Las superficies ocultas reciben impacto directo nulo. La resolución y la tolerancia de profundidad limitan la precisión en bordes y láminas delgadas.

La escala va de cero a la presión dinámica máxima configurada, incluyendo fluctuaciones. Cuando se cambia la velocidad base, también cambia la escala. Para comparar dos modelos, usá la misma velocidad y desactivá las fluctuaciones. El valor en Pa del encabezado corresponde al viento libre. El mapa es una estimación geométrica de incidencia, independiente del cálculo de líneas de flujo. No representa temperatura ni la presión estática del fluido.

Apagá **Mapa de impacto** para ver la geometría gris. **Malla triangular** controla las aristas. Los archivos GLB del carpincho y el Pombero se regeneran con `blender -b -t 4 -P sculpt.py` desde la carpeta de la app. Las dimensiones del Pombero son una interpretación de una fotografía frontal.

La malla de Ruca es una interpretación de su foto, sin texturas. Para regenerarla, ejecutá `blender -b -t 4 -P dogs.py`. Generá el PNG de estudio en `renders/` con `blender -b -t 4 -P render_dogs.py`.

## Color del viento

En ambos modos la línea muestra el cambio relativo del vector de velocidad, calculado como ‖v local − v entrada‖ / ‖v entrada‖. El azul corresponde al viento sin alterar, el verde al 18 %, el naranja al 45 % y el rojo al 85 % o más. El desvío cuenta incluso si la rapidez se mantiene constante. Con velocidad cero se ocultan las líneas. Esta escala es independiente de los pascales sobre la superficie.

## Modelo físico

**Líneas** muestra el campo estacionario. Se ajusta la dimensión mayor de cada objeto a 3,65 unidades. Se muestrean sus triángulos sobre una grilla de 68³ celdas. Para cada eje se calcula una corrección de presión por sobrerrelajación, con flujo normal nulo en las caras sólidas. La combinación lineal de los tres campos permite cambiar la dirección. Se trazan líneas por integración de punto medio con interpolación trilineal. El shader de WebGL anima pulsos según la velocidad local.

Este modo es una aproximación estacionaria de flujo potencial. Cambiar la intensidad modifica la velocidad de las partículas. No hay viscosidad, desprendimiento, turbulencia ni cálculo de fuerzas. Las paredes finas y los detalles menores que una celda pueden perderse. La grilla del visor es una referencia visual.

**Fluido** usa una segunda grilla de 36³ celdas con velocidades en las caras. Cada paso transporta las velocidades por advección semilagrangiana y reduce la divergencia con una proyección de presión. El viento entra por los bordes y las caras sólidas bloquean el flujo normal. Las líneas continuas se integran de nuevo en cada actualización del campo. Cambiar el origen durante la marcha deja evolucionar la estela anterior. Con la simulación pausada, cambiar los ángulos reinicia el campo. La velocidad y las ráfagas regulan el tiempo de transporte. La resolución, la difusión numérica y el límite de subpasos por cuadro restringen la precisión. No se modelan la viscosidad física ni las fuerzas. El mapa de impacto sigue indicando la incidencia directa del viento configurado.

## Publicación interna

`npm run build` genera un sitio estático en `dist/`. La configuración de ejemplo `aerodinamica.conf` presupone Nginx, un certificado para `aerodinamica.csyanzon.ar` y autenticación HTTP básica sobre HTTPS.

1. Apuntá el DNS al servidor y emití el certificado, por ejemplo con Certbot mediante DNS, antes de habilitar la configuración.
2. Creá el archivo de usuarios con `sudo htpasswd -cB /etc/nginx/aerodinamica.htpasswd usuario` solo la primera vez. Omití `-c` al agregar usuarios. Permití la lectura al proceso de Nginx.
3. Copiá el contenido de `dist/` en `/var/www/aerodinamica/` y el archivo de configuración en `/etc/nginx/conf.d/`.
4. Ejecutá `sudo nginx -t && sudo systemctl reload nginx`. Verificá que HTTPS sin credenciales devuelva 401 y que el sitio abra con el usuario creado.
