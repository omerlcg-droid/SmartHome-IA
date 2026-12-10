# Módulo Dormitorio — SmartHome IA

Este módulo forma parte del proyecto Vite ubicado en `E:\SmartHome-IA`. Su página es `Habitaciones/Dormitorio/Dormitorio.html`; no debe ejecutarse como aplicación independiente ni con Python/http.server.

Desde la raíz `E:\SmartHome-IA` ejecuta:

```powershell
npm install
npm run dev:dormitorio
```

La URL del módulo es `http://localhost:5173/Habitaciones/Dormitorio/Dormitorio.html`. Para iniciar la portada general usa `npm run dev`.

El logo y el enlace **Hogar** llevan a `../../index.html`; **Espacios** lleva a `../../index.html#habitaciones`. La página principal no forma parte de este módulo y se conserva sin modificaciones.

MediaPipe Vision, MediaPipe Audio y TensorFlow.js se resuelven mediante paquetes npm. Los binarios WASM y los modelos oficiales de manos/YAMNet se obtienen desde sus direcciones de distribución cuando se activan los sensores.
