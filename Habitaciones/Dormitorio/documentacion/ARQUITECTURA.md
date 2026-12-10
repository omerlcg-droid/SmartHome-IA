# Arquitectura de SmartHome IA

## Flujo general

```text
Habitaciones/Dormitorio/Dormitorio.html
  ├── Habitaciones/Dormitorio/css/style.css
  └── Habitaciones/Dormitorio/js/main.js
       ├── dispositivos.js  → estado único de los 7 dispositivos y clima simulado
       ├── casa.js          → refleja estados en la escena SVG y las métricas
       ├── historial.js     → escucha eventos de dispositivo y persiste actividad
       ├── gestos.js        → cámara HD + MediaPipe Hands + comandos por gesto
       ├── audio.js         → micrófono + Web Audio + YAMNet
       └── entrenamiento.js→ muestras + clasificador personalizado TensorFlow.js
```

## Guía de movimientos

La sección `#guia-movimientos` en `Habitaciones/Dormitorio/Dormitorio.html` describe los comandos de cada dispositivo, con ejemplos de sonido, gestos y controles manuales. El cierre de la ventana usa cuatro dedos extendidos con el pulgar recogido; el gesto de tres dedos la abre. La tarjeta de cámara solicita 1280 × 720 como resolución preferida y mantiene el video completo dentro del contenedor.

## API compartida de dispositivos

`dispositivos.js` es el origen único de verdad. Los módulos de visión, audio y UI no cambian directamente el DOM del resto de componentes; llaman:

```js
setDevice('fan', true, 'gesture');
setDevice('light', false, 'audio');
```

El método valida la clave y emite `smarthome:device`. `casa.js` actualiza tarjetas y escena, e `historial.js` registra el evento. El mismo método solicita el recálculo térmico y se emite `smarthome:climate`.

## Eventos personalizados

| Evento | Emisor | Consumidores |
|---|---|---|
| `smarthome:device` | `dispositivos.js` | `casa.js`, `historial.js`, `main.js` |
| `smarthome:climate` | `dispositivos.js` | `casa.js`, `main.js` |
| `smarthome:toast` | todos los módulos | `main.js` |
| `smarthome:audio-sensitivity` | `main.js` | `audio.js` |

## Archivos principales

- `main.js`: arranque de la aplicación, controles manuales, navegación, tema, sensores e historial visual del clima.
- `casa.js`: estado de tarjetas, texto de escena, temperatura y humedad.
- `gestos.js`: clasificación de gestos por geometría de 18 landmarks seleccionados de los 21 detectados.
- `audio.js`: captura de audio, detector de transitorios, conteo de aplausos y clasificación YAMNet.
- `entrenamiento.js`: captura de ejemplos, extracción de características, entrenamiento y persistencia del modelo TensorFlow.js.
- `dispositivos.js`: estado de equipos y simulación térmica.
- `historial.js`: registro persistente de los últimos 30 cambios.

## Rutas de modelos

Los paquetes de MediaPipe Tasks Vision, MediaPipe Tasks Audio y TensorFlow.js se resuelven mediante npm/Vite. Los archivos WASM, el modelo de manos y YAMNet se cargan desde sus URL oficiales de distribución. Por eso es imprescindible mantener una ruta de ejecución HTTP/HTTPS y disponer de Internet para la carga inicial. No se usan servicios de IA con API key ni se necesita backend.

## Integración de rutas con el portal

El `index.html` raíz del repositorio es la portada del hogar y no pertenece a este módulo. Desde el dormitorio, el logo y **Hogar** regresan a `../../index.html`, mientras que **Espacios** abre `../../index.html#habitaciones`. El módulo `js/navegacion.js` registra estos enlaces y expone `window.SmartHomeNavigation.home()` y `window.SmartHomeNavigation.spaces()` para redirecciones desde otros JavaScript.

Vite se configura desde la raíz `E:\SmartHome-IA` como aplicación multipágina. La entrada del dormitorio permanece en `Habitaciones/Dormitorio/Dormitorio.html`.
