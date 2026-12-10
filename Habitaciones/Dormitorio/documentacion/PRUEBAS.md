# Plan de pruebas

## Validación estática

Ejecuta:

```powershell
npm run check
```

Comprueba rutas locales, imports relativos, IDs del DOM utilizados por JavaScript, nombres de controles y selección de 18 puntos de MediaPipe.

## Pruebas funcionales manuales

| Nº | Prueba | Resultado esperado |
|---:|---|---|
| 1 | Abrir `http://localhost:5173/Habitaciones/Dormitorio/Dormitorio.html` | La interfaz carga con estilos y sin 404 en módulos locales |
| 2 | Cambiar el tema | Se actualiza el tema y persiste tras recargar |
| 3 | Activar cada interruptor manual | La tarjeta, la escena y el historial reflejan el nuevo estado |
| 4 | Abrir la ventana | La etiqueta cambia y la temperatura tiende a bajar |
| 5 | Encender ventilador | La animación del ventilador gira y la temperatura tiende a bajar |
| 6 | Encender luces | La escena ilumina las lámparas y la temperatura objetivo sube ligeramente |
| 7 | Activar cámara y mostrar una mano | Se dibujan los puntos seleccionados y aparece el gesto detectado |
| 8 | Pulgar arriba/abajo | Ventilador ON/OFF |
| 9 | Palma abierta hacia derecha/izquierda | Cortinas abiertas/cerradas |
| 10 | Gesto V / índice | TV ON/OFF |
| 11 | Gesto OK / puño | Lámpara de noche ON/OFF |
| 12 | Un aplauso / dos aplausos cercanos | Luz ON/OFF sin duplicar el mismo evento |
| 13 | Grabar 3 ejemplos de cada categoría | Contadores de entrenamiento se actualizan |
| 14 | Entrenar y recargar | El modelo se guarda y vuelve a cargarse desde IndexedDB |
| 15 | Detener cámara y micrófono | Indicadores vuelven a inactivo y se liberan los tracks |
| 16 | Limpiar historial | Se elimina el listado visible y persistido |

## Limitaciones de validación

El test automatizado no puede conceder permisos físicos ni comprobar la calidad real del micrófono/cámara. Las pruebas 7–15 necesitan un navegador real, dispositivos disponibles y autorización del usuario.

## Validaciones de la versión 1.3.0

- La navegación contiene un enlace a `#guia-movimientos`.
- La guía incluye los siete dispositivos y distingue los comandos por audio, gestos de mano y control manual.
- El gesto de tres dedos abre la ventana y cuatro dedos con el pulgar recogido la cierra.
- El módulo de cámara solicita 1280 × 720 como resolución preferida.
- El contenedor de cámara amplía la vista, conserva la proporción y utiliza `object-fit: contain` para no recortar la mano.

La validación automática no sustituye la prueba con cámara y micrófono reales. Para verificar la captura, prueba Chrome o Edge desde `http://localhost:5173/Habitaciones/Dormitorio/Dormitorio.html`, autoriza la cámara y mantén la mano completa dentro del encuadre.


## Verificación Vite

Desde `E:\SmartHome-IA`, ejecuta `npm run check`, `npm run dev:dormitorio` y `npm run build`. La compilación incorpora `index.html` del portal si está presente y mantiene el dormitorio como entrada multipágina.
