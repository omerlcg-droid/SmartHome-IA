const STORAGE_KEY = 'smarthome-audio-training-samples';
const MODEL_KEY = 'indexeddb://smarthome-audio-custom-v1';
const FEATURE_COUNT = 34;
let samples = loadSamples();
let model = null;
let training = false;

let tensorflowPromise = null;
async function getTensorFlow() {
  tensorflowPromise ||= import('@tensorflow/tfjs').then(async (module) => {
    const tf = module.default && module.default.ready ? module.default : module;
    await tf.ready();
    return tf;
  });
  return tensorflowPromise;
}

function loadSamples() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(value) ? value.filter((item) => Array.isArray(item.features) && item.features.length === FEATURE_COUNT && ['clap', 'other'].includes(item.label)) : [];
  } catch {
    return [];
  }
}

function persistSamples() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(samples)); } catch { /* el entrenamiento actual sigue disponible */ }
}

export function extractAudioFeatures(input) {
  const samplesArray = input instanceof Float32Array ? input : Float32Array.from(input || []);
  if (!samplesArray.length) return new Array(FEATURE_COUNT).fill(0);
  const chunkCount = 32;
  const features = [];
  let globalSquareSum = 0;
  let globalPeak = 0;
  for (let i = 0; i < samplesArray.length; i += 1) {
    const value = Number.isFinite(samplesArray[i]) ? samplesArray[i] : 0;
    globalSquareSum += value * value;
    globalPeak = Math.max(globalPeak, Math.abs(value));
  }
  const rms = Math.sqrt(globalSquareSum / samplesArray.length);
  const chunkSize = Math.max(1, Math.floor(samplesArray.length / chunkCount));
  const energies = [];
  for (let chunk = 0; chunk < chunkCount; chunk += 1) {
    const start = chunk * chunkSize;
    const end = chunk === chunkCount - 1 ? samplesArray.length : Math.min(samplesArray.length, start + chunkSize);
    let squareSum = 0;
    for (let i = start; i < end; i += 1) squareSum += samplesArray[i] * samplesArray[i];
    energies.push(Math.sqrt(squareSum / Math.max(1, end - start)));
  }
  const maxEnergy = Math.max(0.00001, ...energies);
  energies.forEach((energy) => features.push(Math.min(1, energy / maxEnergy)));
  features.push(Math.min(1, rms * 5));
  features.push(Math.min(1, (globalPeak / Math.max(rms, 0.0001)) / 12));
  return features;
}

function updateTrainingUI(message = '') {
  const clapCount = samples.filter((sample) => sample.label === 'clap').length;
  const otherCount = samples.filter((sample) => sample.label === 'other').length;
  const clapNode = document.getElementById('clap-sample-count');
  const otherNode = document.getElementById('noise-sample-count');
  const trainButton = document.getElementById('train-audio-model');
  if (clapNode) clapNode.textContent = String(clapCount);
  if (otherNode) otherNode.textContent = String(otherCount);
  if (trainButton) trainButton.disabled = training || clapCount < 3 || otherCount < 3;
  if (message) {
    const target = document.getElementById('training-message');
    if (target) target.textContent = message;
  }
}

function setProgress(value) {
  const bar = document.getElementById('training-progress-bar');
  if (bar) bar.style.width = `${Math.max(0, Math.min(100, value))}%`;
}

export function getTrainingSampleCounts() {
  return {
    clap: samples.filter((sample) => sample.label === 'clap').length,
    other: samples.filter((sample) => sample.label === 'other').length
  };
}

export function hasCustomAudioModel() {
  return Boolean(model);
}

export async function loadCustomAudioModel() {
  try {
    const tf = await getTensorFlow();
    model = await tf.loadLayersModel(MODEL_KEY);
    const accuracyNode = document.getElementById('training-accuracy');
    if (accuracyNode) accuracyNode.textContent = 'Cargado';
    updateTrainingUI('Modelo personalizado cargado desde el almacenamiento de este navegador.');
    return true;
  } catch {
    updateTrainingUI();
    return false;
  }
}

function collectOneSecond(stream) {
  return new Promise(async (resolve, reject) => {
    let context;
    let source;
    let processor;
    let settled = false;
    let timeoutId = 0;
    let totalSamples = 0;
    const chunks = [];
    const finish = (error, data) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      try { processor?.disconnect(); source?.disconnect(); } catch { /* sin acción */ }
      try { context?.close(); } catch { /* sin acción */ }
      stream.getTracks().forEach((track) => track.stop());
      if (error) reject(error); else resolve(data);
    };
    try {
      context = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: 16000 });
      await context.resume();
      source = context.createMediaStreamSource(stream);
      processor = context.createScriptProcessor(2048, 1, 1);
      processor.onaudioprocess = (event) => {
        const copy = new Float32Array(event.inputBuffer.getChannelData(0));
        chunks.push(copy);
        totalSamples += copy.length;
        event.outputBuffer.getChannelData(0).fill(0);
        if (totalSamples >= context.sampleRate * 1.05) {
          const result = new Float32Array(totalSamples);
          let offset = 0;
          chunks.forEach((part) => { result.set(part, offset); offset += part.length; });
          finish(null, result.subarray(0, Math.floor(context.sampleRate * 1.05)));
        }
      };
      source.connect(processor);
      processor.connect(context.destination);
      timeoutId = window.setTimeout(() => {
        if (!settled) finish(new Error('No se recibió suficiente audio. Revisa el micrófono e inténtalo otra vez.'));
      }, 7000);
    } catch (error) {
      finish(error);
    }
  });
}

export async function recordTrainingSample(label) {
  if (!['clap', 'other'].includes(label)) throw new Error('Categoría de muestra no válida.');
  if (!navigator.mediaDevices?.getUserMedia) throw new Error('El micrófono requiere localhost o HTTPS.');
  const message = label === 'clap' ? 'Preparado: da un aplauso cuando veas la señal…' : 'Preparado: produce un sonido cotidiano o deja el ambiente en silencio…';
  updateTrainingUI(message);
  const button = document.getElementById(label === 'clap' ? 'record-clap-sample' : 'record-noise-sample');
  if (button) { button.disabled = true; button.textContent = '● Grabando…'; }
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    const signal = await collectOneSecond(stream);
    const features = extractAudioFeatures(signal);
    samples.push({ label, features, createdAt: Date.now() });
    samples = samples.slice(-100);
    persistSamples();
    updateTrainingUI(`Muestra guardada (${label === 'clap' ? 'aplauso' : 'otro sonido'}). Puedes grabar más ejemplos.`);
    window.dispatchEvent(new CustomEvent('smarthome:toast', {
      detail: { message: `Muestra de ${label === 'clap' ? 'aplauso' : 'otro sonido'} guardada.`, type: 'success' }
    }));
    return true;
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    updateTrainingUI(error.message || 'No se pudo grabar la muestra.');
    throw error;
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = label === 'clap' ? '＋ Grabar aplauso' : '＋ Grabar otro sonido';
    }
    updateTrainingUI();
  }
}

export async function predictAudioFeatures(features) {
  if (!model) return null;
  let input;
  let prediction;
  try {
    const tf = await getTensorFlow();
    input = tf.tensor2d([features], [1, FEATURE_COUNT]);
    prediction = model.predict(input);
    const values = await prediction.data();
    return { clap: Number(values[0] || 0), other: Number(values[1] || 0) };
  } catch (error) {
    console.warn('No se pudo ejecutar el modelo personalizado:', error);
    return null;
  } finally {
    input?.dispose();
    prediction?.dispose();
  }
}

export async function trainCustomAudioModel() {
  if (training) return;
  const clapSamples = samples.filter((sample) => sample.label === 'clap');
  const otherSamples = samples.filter((sample) => sample.label === 'other');
  if (clapSamples.length < 3 || otherSamples.length < 3) {
    throw new Error('Graba al menos 3 muestras por categoría antes de entrenar.');
  }
  const tf = await getTensorFlow();

  training = true;
  updateTrainingUI('Preparando datos de entrenamiento…');
  setProgress(5);
  let xs;
  let ys;
  let nextModel;
  try {
    await tf.ready();
    const shuffled = [...samples].sort(() => Math.random() - .5);
    const featureData = shuffled.map((sample) => sample.features);
    const labelData = shuffled.map((sample) => sample.label === 'clap' ? [1, 0] : [0, 1]);
    xs = tf.tensor2d(featureData, [featureData.length, FEATURE_COUNT]);
    ys = tf.tensor2d(labelData, [labelData.length, 2]);

    nextModel = tf.sequential();
    nextModel.add(tf.layers.dense({ inputShape: [FEATURE_COUNT], units: 32, activation: 'relu', kernelInitializer: 'heNormal' }));
    nextModel.add(tf.layers.dropout({ rate: .18 }));
    nextModel.add(tf.layers.dense({ units: 16, activation: 'relu' }));
    nextModel.add(tf.layers.dense({ units: 2, activation: 'softmax' }));
    nextModel.compile({ optimizer: tf.train.adam(.008), loss: 'categoricalCrossentropy', metrics: ['accuracy'] });

    const result = await nextModel.fit(xs, ys, {
      epochs: 55,
      batchSize: Math.min(8, Math.max(4, Math.floor(featureData.length / 2))),
      shuffle: true,
      validationSplit: featureData.length >= 10 ? .2 : 0,
      callbacks: {
        onEpochEnd: async (epoch) => {
          setProgress(8 + ((epoch + 1) / 55) * 87);
          updateTrainingUI(`Entrenando red neuronal: época ${epoch + 1}/55…`);
          await tf.nextFrame();
        }
      }
    });
    const metricValues = await nextModel.evaluate(xs, ys);
    const accuracyTensor = Array.isArray(metricValues) ? metricValues[1] : null;
    const trainAccuracy = accuracyTensor ? (await accuracyTensor.data())[0] : (result.history.acc?.at(-1) || 0);
    if (Array.isArray(metricValues)) metricValues.forEach((tensor) => tensor.dispose());

    await nextModel.save(MODEL_KEY);
    model?.dispose();
    model = nextModel;
    nextModel = null;
    setProgress(100);
    const accuracyLabel = `${Math.round(trainAccuracy * 100)}%`;
    const accuracyNode = document.getElementById('training-accuracy');
    if (accuracyNode) accuracyNode.textContent = accuracyLabel;
    updateTrainingUI(`Entrenamiento completado. Exactitud sobre las muestras: ${accuracyLabel}. Modelo guardado en este navegador.`);
    window.dispatchEvent(new CustomEvent('smarthome:toast', {
      detail: { message: `Modelo de audio entrenado · exactitud ${accuracyLabel}`, type: 'success' }
    }));
    return { accuracy: trainAccuracy };
  } catch (error) {
    console.error('Entrenamiento fallido:', error);
    updateTrainingUI(error.message || 'No fue posible completar el entrenamiento.');
    setProgress(0);
    throw error;
  } finally {
    xs?.dispose();
    ys?.dispose();
    nextModel?.dispose();
    training = false;
    updateTrainingUI();
  }
}

export function initTrainingUI() {
  updateTrainingUI();
  document.getElementById('record-clap-sample')?.addEventListener('click', async () => {
    try { await recordTrainingSample('clap'); }
    catch (error) { window.dispatchEvent(new CustomEvent('smarthome:toast', { detail: { message: error.message, type: 'error' } })); }
  });
  document.getElementById('record-noise-sample')?.addEventListener('click', async () => {
    try { await recordTrainingSample('other'); }
    catch (error) { window.dispatchEvent(new CustomEvent('smarthome:toast', { detail: { message: error.message, type: 'error' } })); }
  });
  document.getElementById('train-audio-model')?.addEventListener('click', async () => {
    const button = document.getElementById('train-audio-model');
    button.disabled = true;
    button.textContent = 'Entrenando…';
    try { await trainCustomAudioModel(); }
    catch (error) { window.dispatchEvent(new CustomEvent('smarthome:toast', { detail: { message: error.message, type: 'error' } })); }
    finally { button.innerHTML = 'Entrenar modelo <span>↗</span>'; updateTrainingUI(); }
  });
  // TensorFlow.js se carga al activar audio/entrenamiento, no al abrir la pantalla.
}
