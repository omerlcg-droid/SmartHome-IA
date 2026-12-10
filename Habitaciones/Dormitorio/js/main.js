import './navegacion.js';
import { getState, getTemperature, getDeviceMeta, setDevice } from './dispositivos.js';
import { initRoom } from './casa.js';
import { initHistory } from './historial.js';
import { initTrainingUI } from './entrenamiento.js';

const $ = (id) => document.getElementById(id);
let gestureModule = null;
let audioModule = null;
let chartSamples = Array.from({ length: 24 }, (_, index) => 22.4 + Math.sin(index / 4) * .08);
let lastChartSampleAt = 0;

function showToast(message, type = 'success') {
  const region = $('toast-region');
  if (!region || !message) return;
  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'error' : type === 'success' ? 'success' : ''}`;
  toast.textContent = message;
  region.append(toast);
  window.setTimeout(() => toast.remove(), 3600);
}

function updateClock() {
  const now = new Date();
  const dateLabel = $('today-date');
  const timeLabel = $('current-time');
  if (dateLabel) dateLabel.textContent = now.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
  if (timeLabel) timeLabel.textContent = now.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', hour12: true });
}

function updateTemperatureChart(value) {
  const now = Date.now();
  if (now - lastChartSampleAt >= 5500) {
    chartSamples.push(value);
    chartSamples = chartSamples.slice(-26);
    lastChartSampleAt = now;
  }
  const width = 640;
  const height = 180;
  const min = 18;
  const max = 26;
  const points = chartSamples.map((temp, index) => ({
    x: (index / Math.max(1, chartSamples.length - 1)) * width,
    y: height - ((Math.max(min, Math.min(max, temp)) - min) / (max - min)) * (height - 16) - 8
  }));
  const path = points.map((point, index) => `${index ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const area = `${path} L${width},${height} L0,${height} Z`;
  $('chart-line')?.setAttribute('d', path);
  $('chart-area')?.setAttribute('d', area);
  const last = points[points.length - 1];
  $('chart-point')?.setAttribute('cx', last.x);
  $('chart-point')?.setAttribute('cy', last.y);
}

function setupDevices() {
  document.querySelectorAll('[data-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const device = button.dataset.toggle;
      const current = getState()[device];
      const nextValue = !current;
      if (setDevice(device, nextValue, 'manual')) {
        const meta = getDeviceMeta(device);
        showToast(`${meta.label}: ${nextValue ? meta.on : meta.off}`, 'success');
      }
    });
  });
}

function setupNavigation() {
  const sidebar = $('sidebar');
  $('mobile-menu')?.addEventListener('click', () => sidebar?.classList.toggle('open'));
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      document.querySelectorAll('.nav-link').forEach((item) => item.classList.remove('active'));
      link.classList.add('active');
      sidebar?.classList.remove('open');
    });
  });
  document.addEventListener('click', (event) => {
    if (window.innerWidth <= 900 && sidebar?.classList.contains('open') && !sidebar.contains(event.target) && !event.target.closest('#mobile-menu')) {
      sidebar?.classList.remove('open');
    }
  });
}

function setupTheme() {
  let saved = 'dark';
  try { saved = localStorage.getItem('smarthome-theme-v2') || 'dark'; } catch { /* almacenamiento opcional */ }
  document.body.classList.toggle('dark-mode', saved === 'dark');
  const themeButton = $('theme-toggle');
  if (themeButton) {
    themeButton.setAttribute('aria-pressed', String(saved === 'dark'));
    themeButton.setAttribute('title', saved === 'dark' ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
    themeButton.addEventListener('click', () => {
      document.body.classList.toggle('dark-mode');
      const isDark = document.body.classList.contains('dark-mode');
      themeButton.setAttribute('aria-pressed', String(isDark));
      themeButton.setAttribute('title', isDark ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
      try { localStorage.setItem('smarthome-theme-v2', isDark ? 'dark' : 'light'); } catch { /* almacenamiento opcional */ }
    });
  }
}

function setupSensors() {
  const sensitivity = $('mic-sensitivity');
  const sensitivityLabel = $('mic-sensitivity-label');
  const updateSensitivity = () => {
    const value = Number(sensitivity?.value || .045);
    if (sensitivityLabel) sensitivityLabel.textContent = value < .035 ? 'Alta' : value > .075 ? 'Baja' : 'Media';
    window.dispatchEvent(new CustomEvent('smarthome:audio-sensitivity', { detail: { value } }));
  };
  sensitivity?.addEventListener('input', updateSensitivity);
  updateSensitivity();
  $('camera-start')?.addEventListener('click', async () => {
    try {
      gestureModule ||= await import('./gestos.js');
      await gestureModule.startGestureControl();
    } catch (error) {
      console.error('Inicio de cámara:', error);
    }
  });
  $('camera-stop')?.addEventListener('click', () => gestureModule?.stopGestureControl());

  // El módulo de audio y el modelo YAMNet se descargan solo al solicitar el micrófono.
  $('mic-start')?.addEventListener('click', async () => {
    try {
      audioModule ||= await import('./audio.js');
      window.dispatchEvent(new CustomEvent('smarthome:audio-sensitivity', { detail: { value: Number($('mic-sensitivity')?.value || .045) } }));
      await audioModule.startAudioControl();
    } catch (error) {
      console.error('Inicio de audio:', error);
    }
  });
  $('mic-stop')?.addEventListener('click', () => audioModule?.stopAudioControl());
}

function setupEvents() {
  window.addEventListener('smarthome:toast', (event) => {
    showToast(event.detail?.message, event.detail?.type);
  });
  window.addEventListener('smarthome:climate', (event) => {
    const temperature = Number(event.detail?.temperature ?? getTemperature());
    updateTemperatureChart(temperature);
  });
  window.addEventListener('smarthome:device', (event) => {
    const { label, stateLabel } = event.detail;
    if (label && stateLabel) {
      // La escena y las tarjetas escuchan el mismo evento; aquí se añade una pequeña respuesta háptica si existe.
      if (navigator.vibrate && event.detail.source !== 'manual') navigator.vibrate(35);
    }
  });
}

function setupUnloadSafety() {
  window.addEventListener('pagehide', () => {
    gestureModule?.stopGestureControl();
    audioModule?.stopAudioControl();
  });
}

function initialize() {
  initRoom();
  initHistory();
  initTrainingUI();
  setupDevices();
  setupNavigation();
  setupTheme();
  setupSensors();
  setupEvents();
  setupUnloadSafety();
  updateClock();
  updateTemperatureChart(getTemperature());
  window.setInterval(updateClock, 15000);
  $('device-count').textContent = String(Object.keys(getState()).length);
}

initialize();
