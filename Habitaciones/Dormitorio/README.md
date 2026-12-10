# SmartHome IA — Dormitorio inteligente (v1.3.0)

Aplicación web de domótica simulada que permite controlar un único dormitorio mediante gestos de las manos, aplausos y controles manuales. La interfaz se construye con HTML5, CSS3 y JavaScript modular; utiliza MediaPipe para visión/audio y TensorFlow.js para entrenar un clasificador acústico personalizado desde el navegador.

> **No requiere API keys ni backend.** Se necesita conexión a Internet al iniciar los módulos y modelos alojados en CDN/Google Cloud. La captura de cámara y micrófono se procesa en el navegador.

## 1. Ejecutar en Windows

1. Descomprime el proyecto completo.
2. Entra en la carpeta `SmartHome-IA`.
3. Ejecuta `INICIAR-WINDOWS.bat`.
4. Se abrirá `http://localhost:5500` en el navegador.
5. Autoriza la cámara y el micrófono cuando actives cada sensor.

También puedes ejecutarlo desde PowerShell:

```powershell
cd "RUTA\SmartHome-IA"
python -m http.server 5500
```

Abre `http://localhost:5500` en Chrome o Edge. La cámara y el micrófono requieren `localhost` o HTTPS; abrir `index.html` directamente con `file://` no es compatible con los permisos y módulos del navegador.

Si tienes Node.js instalado, puedes comprobar la estructura sin instalar dependencias:

```powershell
npm run check
```

## 2. Estructura

```text
SmartHome-IA/
├── index.html
├── css/
│   └── style.css
├── js/
│   ├── main.js
│   ├── casa.js
│   ├── gestos.js
│   ├── audio.js
│   ├── dispositivos.js
│   ├── historial.js
│   ├── entrenamiento.js
│   └── pcm-processor.js
├── modelos/
│   └── modelo-gestos/
├── recursos/
│   ├── imagenes/
│   ├── iconos/
│   └── sonidos/
├── documentacion/
├── tests/
├── package.json
├── INICIAR-WINDOWS.bat
└── README.md
```

Los nombres están normalizados en minúsculas para que las rutas funcionen igual en Windows, Linux, macOS y servidores que distinguen mayúsculas/minúsculas.

## 3. Guía visual y controles disponibles

La aplicación incorpora una sección de navegación **Guía de movimientos** con tarjetas ilustradas para cada uno de los siete dispositivos. La cámara se presenta en un panel de mayor tamaño, con resolución preferida de 1280 × 720 y encuadre que conserva la mano completa.



| Elemento | Acción | Comando |
|---|---|---|
| Luz principal | Encender | Un aplauso |
| Luz principal | Apagar | Dos aplausos consecutivos |
| Cortinas | Abrir | Palma abierta y desplazamiento hacia la derecha |
| Cortinas | Cerrar | Palma abierta y desplazamiento hacia la izquierda |
| Ventilador | Encender | Pulgar arriba |
| Ventilador | Apagar | Pulgar abajo |
| Televisor | Encender | Gesto V (índice y medio) |
| Televisor | Apagar | Índice extendido |
| Lámpara de noche | Encender | Gesto OK |
| Lámpara de noche | Apagar | Puño cerrado |
| Ventana | Abrir | Tres dedos extendidos |
| Ventana | Cerrar | Cuatro dedos extendidos con el pulgar recogido |
| Todos | Encender/apagar | Interruptor manual en la tarjeta del dispositivo |

La sección **Guía de movimientos** dentro de la aplicación muestra cada comando con ejemplos visuales. La luz de escritorio se controla manualmente en esta versión. Los gestos se deben mantener estables durante varios fotogramas para disminuir activaciones accidentales. Mantén la mano dentro del recuadro de cámara y evita que los dedos queden fuera del encuadre.

## 4. Visión artificial

- MediaPipe Hand Landmarker calcula 21 landmarks por mano.
- El módulo `js/gestos.js` selecciona 18 landmarks para las reglas de clasificación de gestos.
- La cámara se solicita solo al pulsar **Activar cámara** y solicita una resolución preferida de 1280 × 720 (el navegador puede negociar una resolución menor según el dispositivo).
- Se intenta usar el delegado GPU; si no está disponible, se intenta CPU.
- El archivo del modelo de manos se obtiene de Google Cloud al activar la cámara. No se incluye una copia binaria dentro del ZIP.

Los 18 puntos son un subconjunto de los 21 puntos calculados por MediaPipe; no se afirma que el modelo nativo haya sido reentrenado con 18 puntos.

## 5. Audio y aplausos

El módulo `js/audio.js` combina:

1. **Web Audio API:** captura audio mono y analiza ventanas cortas mediante energía RMS, pico y factor de cresta para detectar transitorios acústicos.
2. **MediaPipe AudioClassifier + YAMNet:** clasificador preentrenado que reconoce 521 categorías de audio. Su clasificación sirve como respaldo/confirmación; no es un reconocedor de voz.
3. **TensorFlow.js personalizado:** clasificador de dos clases (`aplauso` / `otro sonido`) que se entrena con ejemplos grabados desde la misma página.

Para usar el modelo personalizado:

1. Enciende el micrófono.
2. Pulsa **Grabar aplauso** y realiza un aplauso durante la captura.
3. Pulsa **Grabar otro sonido** y registra ruido habitual del ambiente o silencio.
4. Repite hasta tener como mínimo 3 muestras por categoría. Para mejores resultados, se recomiendan entre 15 y 25 muestras variadas por clase.
5. Pulsa **Entrenar modelo**.

El modelo personalizado y las muestras se guardan en el almacenamiento local del navegador (IndexedDB y Local Storage). La exactitud mostrada es sobre los datos de entrenamiento, por lo que no equivale a una evaluación independiente ni garantiza el mismo rendimiento en otros micrófonos o habitaciones.

El control de sensibilidad tiene el nivel más sensible a la izquierda y el menos sensible a la derecha. Si detecta golpes o chasquidos como aplausos, baja la sensibilidad; si no detecta las palmas, súbela.

## 6. Simulación de temperatura y humedad

La lectura no procede de un sensor físico. Es una simulación didáctica que se aproxima gradualmente a una temperatura objetivo:

- Ventana abierta: reduce la temperatura objetivo.
- Ventilador encendido: aplica un enfriamiento menor.
- Luz principal y lámparas encendidas: agregan una carga térmica pequeña.
- Televisor encendido: agrega una carga térmica simulada.
- Ventana abierta: modifica también la humedad simulada.

Los coeficientes están en `js/dispositivos.js`, dentro de `getClimateTarget()` y `updateClimate()`. Se pueden modificar para la demostración, pero no representan una predicción física ni reemplazan un termómetro/higrómetro real.

## 7. Privacidad y permisos

- El navegador muestra los permisos de cámara y micrófono al activarlos.
- El código procesa las señales localmente y no contiene una función para subir video o audio a un servidor propio.
- Se requiere Internet para descargar bibliotecas, el modelo Hand Landmarker y el modelo YAMNet desde sus servidores de distribución.
- Para retirar permisos, usa el icono de permisos de sitio del navegador.
- Para reiniciar el estado, limpia las claves `smarthome-*` del Local Storage y el modelo `smarthome-audio-custom-v1` de IndexedDB.

## 8. Solución de problemas

**La página aparece sin diseño:** verifica que abriste `http://localhost:5500` y que existe `css/style.css`.

**No arranca JavaScript:** abre DevTools (F12) → Console y comprueba que `js/main.js` y los demás módulos se carguen sin error 404.

**No se activa la cámara o el micrófono:** usa Chrome/Edge, entra por localhost, revisa los permisos y cierra otras aplicaciones que estén usando el dispositivo.

**MediaPipe no descarga el modelo:** comprueba la conexión y vuelve a activar la cámara. Se utiliza el modelo remoto oficial.

**No reconoce aplausos:** aumenta la sensibilidad, aleja el micrófono de los altavoces y evita saturar la entrada. Entrena el clasificador con muestras de tu propio entorno.

**El control térmico parece lento:** es intencional: la temperatura se aproxima gradualmente a su valor objetivo para simular inercia térmica. Los coeficientes se ajustan en `js/dispositivos.js`.

## 9. Integración colaborativa con GitHub

- `feature/interfaz-casa`: `index.html`, `css/style.css`, `js/casa.js`.
- `feature/control-gestos`: `js/gestos.js`, carpeta `modelos/`.
- `feature/control-audio`: `js/audio.js`, `js/entrenamiento.js`, `js/pcm-processor.js`.
- `js/dispositivos.js`, `js/historial.js` y `js/main.js` constituyen el contrato compartido; conviene acordar su API antes de editar desde varias ramas.

Antes de fusionar, ejecuta `npm run check` y prueba manualmente cámara, micrófono, comandos, persistencia y temperatura simulada.
