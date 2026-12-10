import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bedroom = path.join(root, 'Habitaciones', 'Dormitorio');
const errors = [];
const pass = (message) => console.log(`✔ ${message}`);
const fail = (message) => errors.push(message);
const exists = (relative) => fs.existsSync(path.join(root, relative));
const read = (relative) => fs.readFileSync(path.join(root, relative), 'utf8');

for (const file of [
  'package.json', 'vite.config.js', 'INICIAR-WINDOWS.bat',
  'Habitaciones/Dormitorio/Dormitorio.html',
  'Habitaciones/Dormitorio/css/style.css',
  'Habitaciones/Dormitorio/js/main.js',
  'Habitaciones/Dormitorio/js/navegacion.js',
  'Habitaciones/Dormitorio/js/gestos.js',
  'Habitaciones/Dormitorio/js/audio.js',
  'Habitaciones/Dormitorio/js/entrenamiento.js',
  'Habitaciones/Dormitorio/js/pcm-processor.js',
  'Habitaciones/Dormitorio/js/dispositivos.js',
  'Habitaciones/Dormitorio/js/casa.js',
  'Habitaciones/Dormitorio/js/historial.js'
]) {
  if (!exists(file)) fail(`Falta el archivo: ${file}`);
}
if (!errors.length) pass('Estructura Vite y módulos del dormitorio presentes.');

const pkg = JSON.parse(read('package.json'));
if (!pkg.devDependencies?.vite) fail('Vite no está declarado en devDependencies.');
if (!pkg.dependencies?.['@mediapipe/tasks-vision'] || !pkg.dependencies?.['@mediapipe/tasks-audio'] || !pkg.dependencies?.['@tensorflow/tfjs']) {
  fail('Faltan dependencias npm de MediaPipe o TensorFlow.js.');
}
if (!pkg.scripts?.dev || !pkg.scripts?.['dev:dormitorio'] || !pkg.scripts?.build || !pkg.scripts?.preview) {
  fail('Faltan scripts Vite dev, dev:dormitorio, build o preview.');
}
if (Object.values(pkg.scripts || {}).some((command) => /python|http\.server|live-server/i.test(command))) {
  fail('Se encontró un servidor ajeno a Vite en los scripts npm.');
} else pass('package.json usa Vite como servidor y empaquetador; no usa Python ni http.server.');

const viteConfig = read('vite.config.js');
if (!viteConfig.includes('Habitaciones/Dormitorio/Dormitorio.html') || !viteConfig.includes("'index.html'") || !viteConfig.includes('rollupOptions')) {
  fail('vite.config.js no incluye la entrada del dormitorio y la página raíz condicional.');
} else pass('Vite reconoce el dormitorio como página multipágina y conserva index.html si existe.');

const html = read('Habitaciones/Dormitorio/Dormitorio.html');
const expectedLinks = [
  ['logo/Hogar', '../../index.html'],
  ['Espacios', '../../index.html#habitaciones']
];
for (const [label, href] of expectedLinks) {
  if (!html.includes(`href="${href}"`)) fail(`El destino ${label} no apunta a ${href}.`);
}
if (!html.includes('data-route="home"') || !html.includes('data-route="spaces"')) fail('Faltan los identificadores de navegación JavaScript.');
if (!html.includes('src="./js/main.js"') || !html.includes('href="./css/style.css"')) fail('Las rutas de entrada CSS/JS del dormitorio no son relativas a su carpeta.');
if (/cdn\.jsdelivr\.net\/npm\/@tensorflow\/tfjs/i.test(html)) fail('TensorFlow.js continúa cargándose desde CDN en el HTML.');
if (!errors.some((error) => error.includes('destino')) && !errors.some((error) => error.includes('navegación'))) pass('Logo y migas navegan al inicio y a la lista de habitaciones.');

// Comprobar referencias locales en el HTML, sin exigir index.html ni CSS del portal que ya pertenecen al repo padre.
const refs = [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)].map((match) => match[1]);
for (const ref of refs) {
  if (/^(?:https?:|#|mailto:|data:|javascript:)/i.test(ref)) continue;
  const clean = ref.split(/[?#]/, 1)[0];
  // ../../index.html pertenece al proyecto padre y se conserva fuera de este ZIP de cambios.
  if (clean === '../../index.html') {
    const resolved = new URL(ref, 'http://localhost/Habitaciones/Dormitorio/Dormitorio.html');
    if (resolved.pathname !== '/index.html') fail(`La ruta de navegación no llega al index raíz: ${ref}`);
    continue;
  }
  const target = path.resolve(bedroom, clean);
  if (!fs.existsSync(target)) fail(`Referencia local no encontrada desde Dormitorio.html: ${ref}`);
}
if (!errors.some((error) => error.includes('Referencia local'))) pass('Todas las referencias CSS y JavaScript del dormitorio existen.');

// Sintaxis de todos los módulos JS y resolución de imports relativos.
const jsDir = path.join(bedroom, 'js');
const jsFiles = fs.readdirSync(jsDir).filter((name) => name.endsWith('.js'));
for (const file of jsFiles) {
  const fullPath = path.join(jsDir, file);
  const syntax = spawnSync(process.execPath, ['--check', fullPath], { encoding: 'utf8' });
  if (syntax.status !== 0) fail(`Sintaxis JS inválida en ${file}: ${syntax.stderr || syntax.stdout}`);
  const source = fs.readFileSync(fullPath, 'utf8');
  const imports = [
    ...[...source.matchAll(/\bfrom\s*["'](\.[^"']+)["']/g)].map((match) => match[1]),
    ...[...source.matchAll(/\bimport\s*\(\s*["'](\.[^"']+)["']\s*\)/g)].map((match) => match[1]),
    ...[...source.matchAll(/new URL\(\s*["'](\.[^"']+)["']/g)].map((match) => match[1])
  ];
  for (const specifier of imports) {
    const target = path.resolve(jsDir, specifier);
    if (specifier === '../../../index.html') {
      const resolved = new URL(specifier, `http://localhost/Habitaciones/Dormitorio/js/${file}`);
      if (resolved.pathname !== '/index.html') fail(`La ruta fallback no llega al index raíz desde ${file}.`);
      continue;
    }
    if (!fs.existsSync(target)) fail(`Import local ${specifier} no existe en ${file}.`);
  }
}
if (!errors.some((error) => error.startsWith('Sintaxis JS inválida'))) pass(`Sintaxis JavaScript válida: ${jsFiles.length} archivos.`);
if (!errors.some((error) => error.startsWith('Import local'))) pass('Todos los imports locales del dormitorio resuelven.');

const navigation = read('Habitaciones/Dormitorio/js/navegacion.js');
const main = read('Habitaciones/Dormitorio/js/main.js');
if (!navigation.includes('window.SmartHomeNavigation') || !main.includes("import './navegacion.js'")) {
  fail('El puente de redirección JavaScript no está conectado al punto de entrada.');
} else pass('Puente JavaScript SmartHomeNavigation disponible para redirecciones.');

const gestureSource = read('Habitaciones/Dormitorio/js/gestos.js');
const audioSource = read('Habitaciones/Dormitorio/js/audio.js');
const trainingSource = read('Habitaciones/Dormitorio/js/entrenamiento.js');
if (!gestureSource.includes("from '@mediapipe/tasks-vision'")) fail('MediaPipe Vision no está importado desde npm.');
if (!audioSource.includes("from '@mediapipe/tasks-audio'")) fail('MediaPipe Audio no está importado desde npm.');
if (!trainingSource.includes("import('@tensorflow/tfjs')")) fail('TensorFlow.js no está cargado como dependencia Vite.');
if (html.includes('tf.min.js')) fail('Quedó una etiqueta CDN de TensorFlow.js en el HTML.');
if (!errors.some((error) => /MediaPipe|TensorFlow/.test(error))) pass('MediaPipe y TensorFlow.js se resuelven mediante dependencias npm.');

if (errors.length) {
  console.error('\nValidación fallida:');
  for (const error of errors) console.error(`✖ ${error}`);
  process.exitCode = 1;
} else {
  console.log('\nValidación completada sin errores estructurales.');
}
