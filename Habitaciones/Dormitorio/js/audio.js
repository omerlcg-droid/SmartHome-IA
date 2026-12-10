import { AudioClassifier, FilesetResolver } from '@mediapipe/tasks-audio';
import { setDevice } from './dispositivos.js';
import { extractAudioFeatures, predictAudioFeatures, hasCustomAudioModel, loadCustomAudioModel } from './entrenamiento.js';

const AUDIO_WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-audio@0.10.35/wasm';
const YAMNET_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/audio_classifier/yamnet/float32/1/yamnet.tflite';

let classifier = null;
let stream = null;
let context = null;
let source = null;
let analyser = null;
let worklet = null;
let scriptProcessor = null;
let running = false;
let visualRaf = 0;
let sampleBuffer = null;
let sampleOffset = 0;
let pulseBuffer = new Float32Array(256);
let pulseOffset = 0;
let noiseFloor = .003;
let lastPulseAt = 0;
let pendingClapTimer = 0;
let clapBatch = [];
let yamnetLabel = 'YAMNet sin cargar';
let yamnetClapScore = 0;
let customClapScore = 0;
let lastYamnetClapAt = 0;
let lastClapCommandAt = 0;
let lastModelPulseAt = 0;
let classifying = false;
let clapSensitivity = .045;
window.addEventListener('smarthome:audio-sensitivity', (event) => {
  const value = Number(event.detail?.value);
  if (Number.isFinite(value)) clapSensitivity = Math.max(.015, Math.min(.12, value));
});

const $ = (id) => document.getElementById(id);

function setMicStatus(active, label = active ? 'Escuchando' : 'Inactivo') {
  const pill = $('mic-status');
  if (pill) {
    pill.classList.toggle('active', active);
    pill.innerHTML = `<i></i> ${label}`;
  }
}

function updateClapCounter() {
  const count = clapBatch.length;
  $('clap-count').textContent = String(count);
  $('clap-action-hint').innerHTML = count === 1
    ? '1 aplauso detectado…<br>Esperando segundo aplauso'
    : '1 aplauso → luz ON<br>2 aplausos → luz OFF';
}

function resetClapBatch() {
  window.clearTimeout(pendingClapTimer);
  pendingClapTimer = 0;
  clapBatch = [];
  updateClapCounter();
}

function executeClapCommand(count) {
  lastClapCommandAt = Date.now();
  resetClapBatch();
  const shouldTurnOn = count === 1;
  const changed = setDevice('light', shouldTurnOn, 'audio');
  $('sound-detected').textContent = count === 1 ? 'Un aplauso' : 'Dos aplausos';
  window.dispatchEvent(new CustomEvent('smarthome:toast', {
    detail: {
      message: count === 1 ? 'Un aplauso: luz principal encendida' : 'Dos aplausos: luz principal apagada',
      type: changed ? 'success' : 'info'
    }
  }));
}

function registerClapPulse(source = 'energy') {
  const now = Date.now();
  // Evita ecos y pulsos residuales inmediatamente después de ejecutar un comando.
  if (now - lastClapCommandAt < 1050) return;
  if (now - lastPulseAt < 280) return;
  if (source === 'model' && now - lastModelPulseAt < 1800) return;
  if (source === 'model') lastModelPulseAt = now;
  lastPulseAt = now;
  clapBatch = clapBatch.filter((time) => now - time <= 850);
  clapBatch.push(now);
  updateClapCounter();
  $('sound-detected').textContent = 'Aplauso detectado';
  window.clearTimeout(pendingClapTimer);
  if (clapBatch.length >= 2) {
    executeClapCommand(2);
    return;
  }
  pendingClapTimer = window.setTimeout(() => {
    if (clapBatch.length === 1) executeClapCommand(1);
    else resetClapBatch();
  }, 870);
}

function processPulseWindow(samples) {
  let squareSum = 0;
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const value = samples[i];
    squareSum += value * value;
    peak = Math.max(peak, Math.abs(value));
  }
  const rms = Math.sqrt(squareSum / samples.length);
  const crestFactor = peak / Math.max(rms, .0001);
  const threshold = Math.max(clapSensitivity, noiseFloor * 2.2);
  const isImpulse = peak > threshold && rms > Math.max(.006, noiseFloor * 1.15) && crestFactor > 2.4;
  if (!isImpulse) noiseFloor = noiseFloor * .93 + Math.min(rms, .04) * .07;
  if (isImpulse) registerClapPulse();
}

function appendAudioSamples(samples) {
  // El detector de transitorios trabaja en ventanas cortas para distinguir uno o dos aplausos.
  for (let i = 0; i < samples.length; i += 1) {
    pulseBuffer[pulseOffset++] = samples[i];
    if (pulseOffset === pulseBuffer.length) {
      processPulseWindow(pulseBuffer);
      pulseOffset = 0;
    }
  }

  // YAMNet requiere aproximadamente un segundo de audio para obtener su primera clasificación.
  let inputOffset = 0;
  while (inputOffset < samples.length) {
    const remaining = sampleBuffer.length - sampleOffset;
    const amount = Math.min(remaining, samples.length - inputOffset);
    sampleBuffer.set(samples.subarray(inputOffset, inputOffset + amount), sampleOffset);
    sampleOffset += amount;
    inputOffset += amount;
    if (sampleOffset >= sampleBuffer.length) {
      const clip = new Float32Array(sampleBuffer);
      sampleOffset = 0;
      classifyClip(clip);
    }
  }
}

async function classifyClip(clip) {
  if (!running || !classifier || !context || classifying) return;
  classifying = true;
  try {
    const results = classifier.classify(clip, context.sampleRate);
    const allCategories = (results || []).flatMap((result) =>
      (result.classifications || []).flatMap((classification) => classification.categories || [])
    );
    allCategories.sort((a, b) => (b.score || 0) - (a.score || 0));
    const top = allCategories[0];
    const clapping = allCategories.find((item) => `${item.categoryName || item.displayName || ''}`.toLowerCase().includes('clapp'));
    yamnetClapScore = clapping?.score || 0;
    if (top) {
      yamnetLabel = top.displayName || top.categoryName || 'Evento acústico';
      $('yamnet-label').textContent = `${yamnetLabel} · ${Math.round((top.score || 0) * 100)}%`;
      if (yamnetClapScore >= .08) $('sound-detected').textContent = `Aplauso · YAMNet ${Math.round(yamnetClapScore * 100)}%`;
      else $('sound-detected').textContent = yamnetLabel;
      // Respaldo neuronal: si YAMNet identifica Clapping con confianza suficiente y
      // el detector de impulsos no registró un pulso reciente, añade el evento.
      if (yamnetClapScore >= .22 && Date.now() - lastPulseAt > 1600 && Date.now() - lastYamnetClapAt > 1800 && Date.now() - lastClapCommandAt > 1600) {
        lastYamnetClapAt = Date.now();
        registerClapPulse('model');
      }
    }
    if (hasCustomAudioModel()) {
      const custom = await predictAudioFeatures(extractAudioFeatures(clip));
      if (custom) {
        customClapScore = custom.clap;
        $('yamnet-label').textContent = `YAMNet + personalizado ${Math.round(custom.clap * 100)}%`;
        if (customClapScore >= .86 && Date.now() - lastPulseAt > 1600 && Date.now() - lastClapCommandAt > 1600) {
          registerClapPulse('model');
        }
      }
    }
  } catch (error) {
    console.warn('Clasificación YAMNet omitida:', error);
    $('yamnet-label').textContent = 'YAMNet disponible · reintentando';
  } finally {
    classifying = false;
  }
}

function drawVisualizer() {
  if (!running || !analyser) return;
  const data = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(data);
  const bars = document.querySelectorAll('.audio-wave i');
  const step = Math.max(1, Math.floor(data.length / bars.length));
  bars.forEach((bar, index) => {
    const value = data[index * step] || 0;
    bar.style.height = `${Math.max(5, 5 + value / 255 * 27)}px`;
  });
  visualRaf = requestAnimationFrame(drawVisualizer);
}

async function loadYamnet() {
  const files = await FilesetResolver.forAudioTasks(AUDIO_WASM_URL);
  return AudioClassifier.createFromOptions(files, {
    baseOptions: { modelAssetPath: YAMNET_MODEL_URL },
    maxResults: 8,
    scoreThreshold: .005,
    displayNamesLocale: 'en'
  });
}

async function connectAudioGraph() {
  context = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
  await context.resume();
  source = context.createMediaStreamSource(stream);
  analyser = context.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = .78;
  source.connect(analyser);
  // 0.975 s coincide con la ventana documentada de YAMNet (15600 muestras a 16 kHz).
  sampleBuffer = new Float32Array(Math.max(1, Math.floor(context.sampleRate * 0.975)));
  sampleOffset = 0;

  if (context.audioWorklet && window.AudioWorkletNode) {
    try {
      await context.audioWorklet.addModule(new URL('./pcm-processor.js', import.meta.url));
      worklet = new AudioWorkletNode(context, 'smarthome-pcm-processor', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1]
      });
      worklet.port.onmessage = (event) => {
        if (running && event.data instanceof Float32Array) appendAudioSamples(event.data);
      };
      source.connect(worklet);
      worklet.connect(context.destination);
      return;
    } catch (error) {
      console.info('AudioWorklet no disponible; se usará el procesador compatible.', error);
    }
  }

  scriptProcessor = context.createScriptProcessor(4096, 1, 1);
  scriptProcessor.onaudioprocess = (event) => {
    if (!running) return;
    appendAudioSamples(new Float32Array(event.inputBuffer.getChannelData(0)));
    event.outputBuffer.getChannelData(0).fill(0);
  };
  source.connect(scriptProcessor);
  scriptProcessor.connect(context.destination);
}

export async function startAudioControl() {
  if (running) return;
  const startButton = $('mic-start');
  startButton.disabled = true;
  startButton.textContent = 'Cargando YAMNet…';
  $('audio-message').textContent = 'Cargando modelo acústico preentrenado…';
  setMicStatus(false, 'Cargando modelo');
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('El micrófono requiere localhost o HTTPS.');
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    if (!classifier) classifier = await loadYamnet();
    // Si el usuario entrenó un modelo personalizado previamente, se recupera al activar el micrófono.
    await loadCustomAudioModel();
    $('yamnet-label').textContent = 'YAMNet · 521 categorías listo';
    await connectAudioGraph();
    running = true;
    setMicStatus(true, 'Escuchando');
    $('audio-visualizer').classList.add('listening');
    $('audio-message').textContent = 'Escuchando sonidos del ambiente';
    $('mic-stop').disabled = false;
    startButton.textContent = 'Micrófono activo';
    drawVisualizer();
    window.dispatchEvent(new CustomEvent('smarthome:toast', {
      detail: { message: 'Micrófono activo. Prueba con uno o dos aplausos.', type: 'success' }
    }));
  } catch (error) {
    console.error(error);
    stopAudioControl();
    const message = error.name === 'NotAllowedError'
      ? 'Permite el acceso al micrófono en el navegador.'
      : error.name === 'NotFoundError' ? 'No se encontró un micrófono disponible.' : (error.message || 'No fue posible iniciar el clasificador de audio.');
    $('audio-message').textContent = 'No se pudo activar el micrófono';
    $('yamnet-label').textContent = classifier ? 'YAMNet listo' : 'YAMNet no disponible';
    window.dispatchEvent(new CustomEvent('smarthome:toast', { detail: { message, type: 'error' } }));
    startButton.disabled = false;
    startButton.textContent = 'Reintentar micrófono';
    throw error;
  }
}

export function stopAudioControl() {
  running = false;
  cancelAnimationFrame(visualRaf);
  window.clearTimeout(pendingClapTimer);
  clapBatch = [];
  updateClapCounter();
  try { worklet?.port && (worklet.port.onmessage = null); worklet?.disconnect(); } catch { /* ya desconectado */ }
  try { scriptProcessor?.disconnect(); } catch { /* ya desconectado */ }
  try { source?.disconnect(); analyser?.disconnect(); } catch { /* ya desconectado */ }
  worklet = null;
  scriptProcessor = null;
  source = null;
  analyser = null;
  if (stream) stream.getTracks().forEach((track) => track.stop());
  stream = null;
  if (context) context.close().catch(() => {});
  context = null;
  classifying = false;
  pulseOffset = 0;
  noiseFloor = .003;
  sampleBuffer = null;
  sampleOffset = 0;
  if ($('audio-visualizer')) $('audio-visualizer').classList.remove('listening');
  if ($('audio-message')) $('audio-message').textContent = 'Micrófono detenido';
  if ($('mic-start')) {
    $('mic-start').disabled = false;
    $('mic-start').innerHTML = 'Activar micrófono <span>→</span>';
  }
  if ($('mic-stop')) $('mic-stop').disabled = true;
  setMicStatus(false);
}

export function initAudioUI() {
  $('mic-start')?.addEventListener('click', () => startAudioControl().catch(() => {}));
  $('mic-stop')?.addEventListener('click', stopAudioControl);
}
