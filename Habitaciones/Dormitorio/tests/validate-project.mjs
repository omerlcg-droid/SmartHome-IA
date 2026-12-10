import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
const ok = (message) => console.log(`✔ ${message}`);
const fail = (message) => errors.push(message);
const read = (relativePath) => fs.readFileSync(path.join(root, relativePath), 'utf8');
const exists = (relativePath) => fs.existsSync(path.join(root, relativePath));

for (const required of [
  'index.html', 'css/style.css', 'js/main.js', 'js/casa.js', 'js/gestos.js',
  'js/audio.js', 'js/dispositivos.js', 'js/historial.js', 'js/entrenamiento.js',
  'js/pcm-processor.js', 'modelos/modelo-gestos/README.md',
  'recursos/imagenes/README.md', 'recursos/iconos/README.md',
  'recursos/sonidos/README.md', 'documentacion/ARQUITECTURA.md',
  'documentacion/CONTROLES.md', 'documentacion/PRUEBAS.md', 'README.md'
]) {
  if (!exists(required)) fail(`Falta el archivo o carpeta esperado: ${required}`);
}
if (!errors.length) ok('La estructura de carpetas está completa.');

const html = read('index.html');
const idMatches = [...html.matchAll(/\bid\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]);
const ids = new Set(idMatches);
const duplicates = idMatches.filter((id, index) => idMatches.indexOf(id) !== index);
if (duplicates.length) fail(`IDs duplicados en index.html: ${[...new Set(duplicates)].join(', ')}`);
else ok(`HTML: ${ids.size} IDs únicos.`);

const localRefs = [
  ...[...html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/g)].map((match) => match[1])
].filter((value) => value && !/^(?:https?:|#|mailto:|data:|javascript:)/i.test(value));
for (const ref of localRefs) {
  const clean = ref.split(/[?#]/, 1)[0];
  if (!exists(clean)) fail(`Ruta local inexistente en index.html: ${ref}`);
}
if (!errors.some((error) => error.includes('Ruta local'))) ok('Las rutas locales de CSS y JavaScript existen.');

const jsFiles = fs.readdirSync(path.join(root, 'js')).filter((name) => name.endsWith('.js'));
for (const file of jsFiles) {
  const relative = `js/${file}`;
  const source = read(relative);
  const syntax = spawnSync(process.execPath, ['--check', path.join(root, relative)], { encoding: 'utf8' });
  if (syntax.status !== 0) fail(`Sintaxis inválida en ${relative}: ${syntax.stderr || syntax.stdout}`);

  const relativeImports = [
    ...[...source.matchAll(/\bfrom\s*["'](\.[^"']+)["']/g)].map((match) => match[1]),
    ...[...source.matchAll(/\bimport\s*\(\s*["'](\.[^"']+)["']\s*\)/g)].map((match) => match[1]),
    ...[...source.matchAll(/new\s+URL\(\s*["'](\.[^"']+)["']/g)].map((match) => match[1])
  ];
  for (const specifier of relativeImports) {
    const target = path.resolve(path.dirname(path.join(root, relative)), specifier);
    if (!fs.existsSync(target)) fail(`Import relativo inexistente en ${relative}: ${specifier}`);
  }

  const domRefs = [
    ...[...source.matchAll(/\$\(\s*["']([^"']+)["']\s*\)/g)].map((match) => match[1]),
    ...[...source.matchAll(/getElementById\(\s*["']([^"']+)["']\s*\)/g)].map((match) => match[1])
  ];
  for (const id of new Set(domRefs)) {
    if (!ids.has(id)) fail(`ID #${id} usado en ${relative} pero ausente en index.html`);
  }
}
if (!errors.some((error) => error.startsWith('Sintaxis inválida'))) ok(`Sintaxis JavaScript: ${jsFiles.length} módulos válidos.`);
if (!errors.some((error) => error.startsWith('Import relativo'))) ok('Todos los imports relativos resuelven.');
if (!errors.some((error) => error.startsWith('ID #'))) ok('Las referencias estáticas del DOM apuntan a IDs existentes.');

const htmlDeviceKeys = [...html.matchAll(/data-toggle\s*=\s*["']([^"']+)["']/g)].map((match) => match[1]);
const devicesSource = read('js/dispositivos.js');
const stateBlock = devicesSource.match(/const DEFAULT_STATE\s*=\s*\{([\s\S]*?)\};/);
const stateKeys = stateBlock ? [...stateBlock[1].matchAll(/([A-Za-z_$][\w$]*)\s*:/g)].map((match) => match[1]) : [];
for (const key of htmlDeviceKeys) {
  if (!stateKeys.includes(key)) fail(`El control data-toggle="${key}" no existe en DEFAULT_STATE.`);
}
for (const key of stateKeys) {
  if (!htmlDeviceKeys.includes(key)) fail(`El dispositivo ${key} no tiene interruptor en el HTML.`);
}
if (htmlDeviceKeys.length === 7 && stateKeys.length === 7) ok('Los 7 controles de la interfaz coinciden con el estado central.');
else fail(`Cantidad de dispositivos inesperada: HTML=${htmlDeviceKeys.length}; estado=${stateKeys.length}.`);

const stylesheet = read('css/style.css');
if (!stylesheet.includes('translateX(-130px)') || !stylesheet.includes('translateX(130px)') || !stylesheet.includes('transform-origin:right center') || !stylesheet.includes('rotateY(28deg)')) {
  fail('La animación de cortinas o la orientación de apertura de la ventana no coincide con la configuración corregida.');
} else ok('Animación: cortinas cerradas cubriendo el paño central y desplazamiento hacia ambos extremos; ventana con bisagra derecha.');

const gestures = read('js/gestos.js');
if (!html.includes('id=\"guia-movimientos\"') || !html.includes('href=\"#guia-movimientos\"')) fail('La guía de movimientos debe tener sección y enlace en la navegación.');
for (const label of ['Luz principal', 'Cortinas', 'Ventilador', 'Televisor', 'Lámpara de noche', 'Ventana', 'Luz de escritorio']) {
  if (!html.includes(label)) fail(`La guía debe explicar el control de ${label}.`);
}
if (!gestures.includes("'four': () => setDevice('windowOpen', false, 'gesture')") || !gestures.includes("key: 'four'") || !html.includes('Cuatro dedos, pulgar doblado')) fail('El gesto de cuatro dedos con pulgar recogido debe cerrar la ventana y aparecer en la guía.');
if (!gestures.includes('width: { ideal: 1280 }, height: { ideal: 720 }')) fail('La cámara debe solicitar una resolución preferida de 1280 × 720.');
const landmarks = gestures.match(/const FEATURE_LANDMARKS\s*=\s*\[([^\]]+)\]/);
const landmarkValues = landmarks ? landmarks[1].split(',').map((value) => Number(value.trim())) : [];
if (landmarkValues.length !== 18 || new Set(landmarkValues).size !== 18 || landmarkValues.some((value) => !Number.isInteger(value) || value < 0 || value > 20)) {
  fail('El vector de landmarks debe tener exactamente 18 índices únicos dentro del rango 0–20.');
} else ok('El clasificador selecciona 18 landmarks únicos de los 21 de MediaPipe.');


// Prueba unitaria ligera del estado y del modelo térmico, sin navegador ni sensores.
const emittedEvents = [];
globalThis.window = { dispatchEvent: (event) => emittedEvents.push(event) };
globalThis.localStorage = {
  // Simula una sesión anterior que dejó cortinas y ventana abiertas.
  getItem: (key) => key === 'smarthome-device-state' ? JSON.stringify({ curtains: true, windowOpen: true }) : null,
  setItem: () => {},
  removeItem: () => {}
};
globalThis.CustomEvent = class CustomEvent {
  constructor(type, options = {}) { this.type = type; this.detail = options.detail; }
};
const originalSetInterval = globalThis.setInterval;
globalThis.setInterval = () => 0;
try {
  const devices = await import('../js/dispositivos.js');
  const initial = devices.getState();
  if (Object.keys(initial).length !== 7 || initial.curtains !== false || initial.windowOpen !== false || Object.values(initial).some(Boolean)) {
    fail('El dormitorio debe iniciar con todos los dispositivos apagados, cortinas recogidas/cerradas y ventana cerrada, incluso si había un estado anterior guardado.');
  } else ok('El inicio de sesión restablece las cortinas y la ventana al estado cerrado aunque localStorage conserve un estado abierto.');
  devices.setDevice('windowOpen', true, 'test');
  const windowClimate = emittedEvents.filter((event) => event.type === 'smarthome:climate').at(-1);
  if (!windowClimate || windowClimate.detail.target >= 22.4 || !Number.isFinite(windowClimate.detail.humidity)) {
    fail('Abrir la ventana no actualiza el modelo de clima esperado.');
  }
  devices.setDevice('light', true, 'test');
  const lightClimate = emittedEvents.filter((event) => event.type === 'smarthome:climate').at(-1);
  if (!lightClimate || lightClimate.detail.target <= windowClimate.detail.target) {
    fail('Encender la luz no incrementa la temperatura objetivo simulada.');
  }
  devices.setDevice('fan', true, 'test');
  const fanClimate = emittedEvents.filter((event) => event.type === 'smarthome:climate').at(-1);
  if (!fanClimate || fanClimate.detail.target >= lightClimate.detail.target) {
    fail('Encender el ventilador no reduce la temperatura objetivo simulada.');
  }
  if (devices.getTemperature() < 16 || devices.getTemperature() > 29 || devices.getHumidity() < 30 || devices.getHumidity() > 75) {
    fail('La simulación térmica salió de los rangos de seguridad visual definidos.');
  }
  if (!errors.some((error) => error.includes('Estado inicial')) && !errors.some((error) => error.includes('modelo de clima')) && !errors.some((error) => error.includes('temperatura objetivo'))) {
    ok('Prueba del estado central y respuesta térmica de ventana, luz y ventilador.');
  }
} catch (error) {
  fail(`No se pudo ejecutar la prueba del módulo de dispositivos: ${error.message}`);
} finally {
  globalThis.setInterval = originalSetInterval;
}

if (errors.length) {
  console.error('\nValidación fallida:');
  for (const error of errors) console.error(`✖ ${error}`);
  process.exitCode = 1;
} else {
  console.log('\nValidación completada sin errores estructurales.');
}
