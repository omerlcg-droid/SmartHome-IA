# SmartHome IA — integración Vite del dormitorio

Esta entrega es una **actualización para integrar en el repositorio existente** `E:\SmartHome-IA`. No contiene ni reemplaza el `index.html` principal que ya tienes, ni sus archivos `style.css` e `index.css`.

## Ubicación de archivos

Copia el contenido de esta carpeta sobre `E:\SmartHome-IA` y permite combinar carpetas. Si ya tienes un `package.json` en la raíz, **combina** los scripts y dependencias que aparecen en el paquete entregado; no elimines dependencias que utilicen Sala, Cocina u otros módulos:

```text
E:\SmartHome-IA\
├── index.html                         # Se conserva sin modificar
├── style.css                          # Se conserva sin modificar
├── index.css                           # Se conserva sin modificar
├── package.json                        # Scripts/dependencias Vite (combinar si ya existe)
├── vite.config.js                      # Entrada multipágina
├── INICIAR-WINDOWS.bat                 # Inicia Vite
├── scripts\validate-dormitorio.mjs
└── Habitaciones\
    └── Dormitorio\
        ├── Dormitorio.html
        ├── css\style.css
        ├── js\...
        └── documentacion\...
```

**No reemplaces `E:\SmartHome-IA\index.html`.** El archivo de inicio que compartiste permanece como la portada del hogar y el perfil de habitaciones.

## Instalar y ejecutar

Abre una terminal en `E:\SmartHome-IA`:

```powershell
npm install
npm run check
npm run dev
```

Vite iniciará el portal en `http://localhost:5173/index.html`.

Para abrir directamente el dormitorio:

```powershell
npm run dev:dormitorio
```

Dirección directa:

```text
http://localhost:5173/Habitaciones/Dormitorio/Dormitorio.html
```

## Navegación desde el dormitorio

- El logo de SmartHome y **Hogar** redirigen a `../../index.html`.
- **Espacios** redirige a `../../index.html#habitaciones`.
- El dormitorio conserva la ruta `Habitaciones/Dormitorio/Dormitorio.html`.

El módulo `js/navegacion.js` proporciona además una API para redirecciones desde otros JavaScript:

```js
window.SmartHomeNavigation.home();
window.SmartHomeNavigation.spaces();
```

Los enlaces HTML mantienen destinos reales para que funcionen incluso si JavaScript no está disponible.

## Compilar para producción

```powershell
npm run build
npm run preview
```

La configuración incorpora como entradas multipágina las páginas que ya existan: portada, Sala, Cocina, Dormitorio y Baño. No edita las páginas de los demás ambientes. Así se conservan sus rutas al publicar el resultado completo.

## Tecnologías

- Vite 6 como único servidor de desarrollo y empaquetador.
- MediaPipe Tasks Vision y Tasks Audio instalados desde npm.
- TensorFlow.js instalado desde npm y cargado dinámicamente al usar el entrenamiento de audio.
- Los modelos binarios de MediaPipe/YAMNet continúan descargándose desde sus ubicaciones oficiales cuando el usuario activa cámara o micrófono.

La cámara y el micrófono requieren `localhost` o HTTPS. Se necesita Internet al inicio para instalar dependencias y descargar los modelos externos.
