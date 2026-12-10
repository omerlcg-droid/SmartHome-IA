# Modelo de manos

`js/gestos.js` carga el modelo oficial `Hand Landmarker` de MediaPipe desde Google Cloud cuando se activa la cámara. El archivo `.task` no se incluye en el ZIP para evitar duplicar un recurso externo; el navegador lo descarga al iniciar el módulo.

MediaPipe detecta 21 landmarks. La aplicación selecciona 18 índices para calcular sus reglas de gesto: `[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20]`.

Esta clasificación de gestos es geométrica y basada en reglas. No se debe describir como un modelo supervisado de gestos entrenado por el equipo.
