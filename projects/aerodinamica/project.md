¿Qué pasa si le da un viento de 60 km/h a un carpincho? El hocico es un buen lugar para empezar a mirar, pero la parte más interesante está un poco más abajo. Según el ángulo del viento, una pata delantera puede recibir el aire de lleno o quedar a resguardo detrás del pecho.

Quería poder repetir ese experimento con cualquier objeto, desde un mate hasta una camioneta. Así nació este túnel de viento que corre en el navegador con Three.js y WebGL.

![El carpincho en el simulador con viento de 60 km/h, origen de 235° y el mapa de impacto activado](./assets/tunel.png)

## Qué significa el rojo

En la captura hay dos escalas de color. Una está sobre el carpincho y la otra, en las líneas que lo rodean. Separarlas fue una de las decisiones más importantes del proyecto.

**Sobre la superficie**, el color estima la presión que ejerce el viento al pegar de frente. Para saber qué partes quedan protegidas, coloqué una cámara virtual que mira en el sentido del viento. Desde esa cámara guardo la distancia hasta la primera superficie que encuentra el aire. Así, si el pecho tapa una pata, la pata queda fuera del impacto directo.

Con el aire a 60 km/h y una densidad de 1,225 kg/m³, la presión dinámica es de unos 170 pascales. Uso ese valor como referencia y lo multiplico por el cuadrado del coseno del ángulo entre el viento y la normal de la superficie. Si el aire llega a 45°, la estimación baja a unos 85 pascales. Si pasa rozando, se acerca a cero.

**En las líneas**, el color indica cuánto cambió el viento respecto del que entró al túnel. Ahí importa tanto la rapidez como la dirección. Una corriente que dobla para pasar por encima del lomo puede cambiar de azul a naranja aunque siga viajando a 60 km/h.

![Líneas continuas de flujo alrededor del lomo y entre las patas, con el mapa de impacto apagado](./assets/fluido.png)

## Cómo conseguí que respondiera al girar el viento

El carpincho tiene 44.000 triángulos. Para calcular el movimiento del aire, primero marco las celdas de una grilla tridimensional que toca la malla. Después uso dos métodos según lo que quiera observar.

En **Líneas**, calculo una vez cómo se desvía el aire cuando viene de cada uno de los tres ejes. El modelo de flujo potencial me permite combinar esas tres soluciones para obtener cualquier dirección intermedia. Por eso puedo arrastrar la esfera y ver cómo cambian las trayectorias sin resolver todo el problema de nuevo.

En **Fluido**, el estado anterior importa. En cada paso transporto las velocidades del aire y aplico una corrección de presión para reducir la compresión artificial que introduce el cálculo. Uso una grilla más chica, de 36 celdas por lado frente a las 68 del primer modo, para poder actualizarla durante la simulación.

La diferencia se ve bien al invertir el viento. Probá poner la fluctuación en cero, dejá que el aire rodee al carpincho y cambiá el origen de 235° a 55° sin pausar. En Líneas vas a ver la nueva solución enseguida. En Fluido podés seguir cómo se reorganiza la corriente que venía en sentido contrario.

## Del carpincho a tu propio modelo

También incluí una porción de dulce de batata con queso, un mate, el Pombero, una Amarok y a Ruca, modelada en Blender a partir de una foto. Si querés probar otra geometría, exportala desde Blender como GLB sin compresión y elegí **Importar 3D**. También se admiten OBJ y STL. El archivo se procesa en la memoria del navegador.

Hay un límite importante al comparar objetos. El túnel ajusta todos los modelos al mismo encuadre y la grilla pierde detalles pequeños. Sirve para explorar dónde incide el viento, qué queda a resguardo y cómo se forma una estela. Para calcular la resistencia real de la Amarok harían falta, entre otras cosas, sus dimensiones físicas y un modelo de turbulencia validado.

Para correr el simulador localmente, abrí la carpeta `apps/aerodinamica` del repositorio, ejecutá `npm ci` y después `npm run dev`. Abrí la dirección que muestra Vite en un navegador con WebGL 2.
