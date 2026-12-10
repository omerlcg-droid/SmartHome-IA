import { FilesetResolver, HandLandmarker } from 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/vision_bundle.mjs';
import { setDevice } from './dispositivos.js';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const HAND_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
// Se eligen 18 puntos útiles para las reglas de gesto. MediaPipe sigue calculando sus 21 landmarks originales.
const FEATURE_LANDMARKS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 18, 20];
const CONNECTIONS = [
  [0,1],[1,2],[2,3],[3,4], [0,5],[5,6],[6,7],[7,8], [5,9],[9,10],[10,11],[11,12],
  [9,13],[13,14],[14,15],[15,16], [13,17],[17,18],[18,19],[19,20],[0,17]
];

let landmarker = null;
let stream = null;
let running = false;
let rafId = 0;
let lastVideoTime = -1;
let stableCandidate = '';
let stableFrames = 0;
let lastTriggered = '';
let lastActionAt = 0;
let motionAnchor = null;
let lastMotionAt = 0;

const $ = (id) => document.getElementById(id);

function setCameraStatus(active, label = active ? 'Activo' : 'Inactivo') {
  const pill = $('camera-status');
  if (pill) {
    pill.classList.toggle('active', active);
    pill.innerHTML = `<i></i> ${label}`;
  }
}

function setGestureName(name, confidence = null) {
  $('gesture-detected').textContent = name || 'Ninguno';
  $('gesture-confidence').textContent = confidence == null ? '—' : `${Math.round(confidence * 100)}%`;
}

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
}

function fingerExtended(landmarks, tip, pip) {
  return landmarks[tip].y < landmarks[pip].y - 0.018;
}

function recognizeStaticGesture(points18) {
  // Índices del vector de 18 puntos seleccionados (no del arreglo bruto de 21).
  const index = fingerExtended(points18, 8, 6);
  const middle = fingerExtended(points18, 12, 10);
  const ring = fingerExtended(points18, 15, 14);
  const pinky = fingerExtended(points18, 17, 16);
  const thumbExtended = distance(points18[4], points18[1]) > .105;
  const thumbUp = thumbExtended && points18[4].y < points18[3].y - 0.045;
  const thumbDown = thumbExtended && points18[4].y > points18[3].y + 0.045;
  const otherFolded = !index && !middle && !ring && !pinky;

  if (thumbUp && otherFolded) return { key: 'thumb-up', label: 'Pulgar arriba', confidence: .93 };
  if (thumbDown && otherFolded) return { key: 'thumb-down', label: 'Pulgar abajo', confidence: .92 };
  if (index && middle && ring && !pinky) return { key: 'three', label: 'Tres dedos', confidence: .89 };
  if (index && middle && ring && pinky && !thumbExtended) return { key: 'four', label: 'Cuatro dedos (pulgar recogido)', confidence: .88 };
  if (index && middle && !ring && !pinky) return { key: 'peace', label: 'Señal de victoria (V)', confidence: .91 };
  if (index && !middle && !ring && !pinky) return { key: 'point', label: 'Índice extendido', confidence: .90 };

  const thumbIndexClose = distance(points18[4], points18[8]) < .065;
  if (thumbIndexClose && middle && ring && pinky) return { key: 'ok', label: 'Gesto OK', confidence: .88 };
  if (index && middle && ring && pinky) return { key: 'open-palm', label: 'Palma abierta', confidence: .94 };
  if (!index && !middle && !ring && !pinky) return { key: 'fist', label: 'Puño cerrado', confidence: .86 };
  return { key: 'hand', label: 'Mano detectada', confidence: .72 };
}

function fireGesture(gesture) {
  const now = Date.now();
  if (now - lastActionAt < 1050) return;
  lastActionAt = now;
  lastTriggered = gesture.key;
  const actions = {
    'thumb-up': () => setDevice('fan', true, 'gesture'),
    'thumb-down': () => setDevice('fan', false, 'gesture'),
    'peace': () => setDevice('tv', true, 'gesture'),
    'point': () => setDevice('tv', false, 'gesture'),
    'ok': () => setDevice('bedsideLamp', true, 'gesture'),
    'fist': () => setDevice('bedsideLamp', false, 'gesture'),
    'three': () => setDevice('windowOpen', true, 'gesture'),
    'four': () => setDevice('windowOpen', false, 'gesture')
  };
  if (actions[gesture.key]) {
    const changed = actions[gesture.key]();
    if (changed) {
      window.dispatchEvent(new CustomEvent('smarthome:toast', {
        detail: { message: `${gesture.label}: acción ejecutada`, type: 'success' }
      }));
    }
  }
}

function checkCurtainMovement(points18) {
  const now = Date.now();
  const screenX = 1 - points18[0].x; // la vista previa está espejada para que el movimiento sea natural.
  if (!motionAnchor || now - motionAnchor.time > 850) {
    motionAnchor = { x: screenX, time: now };
    return;
  }
  const delta = screenX - motionAnchor.x;
  if (Math.abs(delta) > .17 && now - lastMotionAt > 1350) {
    lastMotionAt = now;
    motionAnchor = { x: screenX, time: now };
    const shouldOpen = delta > 0;
    const changed = setDevice('curtains', shouldOpen, 'gesture');
    setGestureName(shouldOpen ? 'Movimiento a la derecha' : 'Movimiento a la izquierda', .87);
    if (changed) {
      window.dispatchEvent(new CustomEvent('smarthome:toast', {
        detail: { message: shouldOpen ? 'Cortinas abiertas con la mano' : 'Cortinas cerradas con la mano', type: 'success' }
      }));
    }
  }
}

function drawHand(landmarks) {
  const video = $('camera-video');
  const canvas = $('camera-overlay');
  if (!video || !canvas) return;
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) return;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  ctx.lineWidth = Math.max(2, width / 260);
  ctx.strokeStyle = 'rgba(117, 231, 220, .88)';
  ctx.lineCap = 'round';
  CONNECTIONS.forEach(([a, b]) => {
    ctx.beginPath();
    ctx.moveTo(landmarks[a].x * width, landmarks[a].y * height);
    ctx.lineTo(landmarks[b].x * width, landmarks[b].y * height);
    ctx.stroke();
  });
  FEATURE_LANDMARKS.forEach((index) => {
    const point = landmarks[index];
    ctx.beginPath();
    ctx.arc(point.x * width, point.y * height, Math.max(3, width / 150), 0, Math.PI * 2);
    ctx.fillStyle = index === 0 ? '#f7d59c' : '#ecfffb';
    ctx.fill();
    ctx.strokeStyle = '#328b91';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
}

function clearOverlay() {
  const canvas = $('camera-overlay');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function renderLoop() {
  if (!running || !landmarker) return;
  const video = $('camera-video');
  if (video?.readyState >= 2 && video.currentTime !== lastVideoTime) {
    lastVideoTime = video.currentTime;
    try {
      const result = landmarker.detectForVideo(video, performance.now());
      const landmarks = result.landmarks?.[0];
      if (landmarks) {
        drawHand(landmarks);
        const points18 = FEATURE_LANDMARKS.map((index) => landmarks[index]);
        const gesture = recognizeStaticGesture(points18);
        setGestureName(gesture.label, gesture.confidence);
        if (gesture.key === stableCandidate) stableFrames += 1;
        else { stableCandidate = gesture.key; stableFrames = 1; }
        if (stableFrames >= 5 && gesture.key !== lastTriggered && gesture.key !== 'hand' && gesture.key !== 'open-palm') {
          fireGesture(gesture);
        }
        if (gesture.key === 'open-palm') checkCurtainMovement(points18);
        else motionAnchor = null;
        if (gesture.key === 'hand' || gesture.key === 'open-palm') lastTriggered = '';
      } else {
        clearOverlay();
        setGestureName('Buscando mano');
        stableCandidate = '';
        stableFrames = 0;
        lastTriggered = '';
        motionAnchor = null;
      }
    } catch (error) {
      console.warn('Frame de MediaPipe omitido:', error);
    }
  }
  rafId = requestAnimationFrame(renderLoop);
}

export async function startGestureControl() {
  if (running) return;
  const startButton = $('camera-start');
  startButton.disabled = true;
  startButton.textContent = 'Preparando cámara…';
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Este navegador no permite acceder a la cámara. Usa localhost o HTTPS.');
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 24, max: 30 } },
      audio: false
    });
    const video = $('camera-video');
    video.srcObject = stream;
    await video.play();
    const vision = await FilesetResolver.forVisionTasks(WASM_URL);
    const landmarkerOptions = {
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: .55,
      minHandPresenceConfidence: .55,
      minTrackingConfidence: .55
    };
    try {
      landmarker = await HandLandmarker.createFromOptions(vision, {
        ...landmarkerOptions,
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' }
      });
    } catch (gpuError) {
      console.warn('GPU no disponible para MediaPipe; se intenta CPU.', gpuError);
      landmarker = await HandLandmarker.createFromOptions(vision, {
        ...landmarkerOptions,
        baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' }
      });
    }
    running = true;
    $('camera-placeholder').hidden = true;
    $('camera-stop').disabled = false;
    startButton.textContent = 'Cámara activa';
    setCameraStatus(true, 'Activo · 18/21 puntos');
    window.dispatchEvent(new CustomEvent('smarthome:toast', { detail: { message: 'Cámara activada. Muestra tu mano frente a ella.', type: 'success' } }));
    renderLoop();
  } catch (error) {
    console.error(error);
    stopGestureControl();
    const message = error.name === 'NotAllowedError'
      ? 'Permite el acceso a la cámara en el navegador.'
      : error.name === 'NotFoundError' ? 'No se encontró una cámara disponible.' : (error.message || 'No fue posible iniciar MediaPipe.');
    window.dispatchEvent(new CustomEvent('smarthome:toast', { detail: { message, type: 'error' } }));
    startButton.disabled = false;
    startButton.textContent = 'Reintentar cámara';
    throw error;
  }
}

export function stopGestureControl() {
  running = false;
  cancelAnimationFrame(rafId);
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null;
  if (landmarker) {
    try { landmarker.close(); } catch { /* liberar cámara es prioritario */ }
    landmarker = null;
  }
  const video = $('camera-video');
  if (video) video.srcObject = null;
  clearOverlay();
  if ($('camera-placeholder')) $('camera-placeholder').hidden = false;
  if ($('camera-start')) {
    $('camera-start').disabled = false;
    $('camera-start').innerHTML = 'Activar cámara <span>→</span>';
  }
  if ($('camera-stop')) $('camera-stop').disabled = true;
  setCameraStatus(false);
  setGestureName('Ninguno');
  stableCandidate = '';
  stableFrames = 0;
  lastTriggered = '';
  motionAnchor = null;
  lastMotionAt = 0;
  lastActionAt = 0;
}
