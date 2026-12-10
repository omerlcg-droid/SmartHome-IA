import { getState, getDeviceMeta, getTemperature, getHumidity, getTemperatureTrend } from './dispositivos.js';

const SCENE_CLASSES = {
  light: 'light-on', fan: 'fan-on', curtains: 'curtains-open', tv: 'tv-on',
  bedsideLamp: 'lamp-on', deskLamp: 'desk-lamp-on', windowOpen: 'window-open'
};

function text(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

function paintState(state) {
  const scene = document.getElementById('bedroom-scene');
  if (scene) {
    Object.entries(SCENE_CLASSES).forEach(([key, className]) => scene.classList.toggle(className, Boolean(state[key])));
  }

  const count = Object.values(state).filter(Boolean).length;
  text('active-device-value', String(count));
  text('active-device-label', count ? `${count} dispositivo${count === 1 ? '' : 's'} en funcionamiento` : 'Todo en reposo');
  text('device-status-summary', count ? `${count} dispositivo${count === 1 ? '' : 's'} activo${count === 1 ? '' : 's'}` : 'Todos disponibles');

  const labels = {
    light: 'scene-light-state', fan: 'scene-fan-state', curtains: 'scene-curtains-state', windowOpen: 'scene-window-state'
  };
  Object.entries(labels).forEach(([key, id]) => {
    const meta = getDeviceMeta(key);
    text(id, state[key] ? meta.on : meta.off);
  });

  Object.keys(state).forEach((key) => {
    const cardKey = key === 'windowOpen' ? 'window' : key;
    const card = document.querySelector(`[data-device-card="${cardKey}"]`);
    card?.classList.toggle('is-on', Boolean(state[key]));
    const toggle = document.querySelector(`[data-toggle="${key}"]`);
    if (toggle) {
      toggle.setAttribute('aria-pressed', String(Boolean(state[key])));
      toggle.title = state[key] ? 'Desactivar' : 'Activar';
    }
    const label = document.querySelector(`[data-state-label="${key}"]`);
    if (label) {
      label.textContent = state[key] ? getDeviceMeta(key).on : getDeviceMeta(key).off;
      label.classList.toggle('is-on', Boolean(state[key]));
    }
  });

  const caption = document.getElementById('scene-caption-text');
  if (caption) {
    const phrases = [];
    if (state.light) phrases.push('iluminación principal activa');
    if (state.fan) phrases.push('ventilador en marcha');
    if (state.curtains) phrases.push('cortinas abiertas');
    if (state.windowOpen) phrases.push('ventana ventilando');
    if (state.tv) phrases.push('televisor encendido');
    if (state.bedsideLamp) phrases.push('lámpara de noche activa');
    if (state.deskLamp) phrases.push('luz de escritorio activa');
    caption.textContent = phrases.length ? `Ambiente actualizado: ${phrases.join(' · ')}.` : 'Tu espacio está listo. Enciende un dispositivo para comenzar.';
  }
  text('scene-time', state.windowOpen ? 'Ventilación natural' : state.curtains ? 'Luz natural filtrada' : 'Ambiente interior');
}

function paintClimate(data = {}) {
  const temperature = Number(data.temperature ?? getTemperature());
  const currentHumidity = Number(data.humidity ?? getHumidity());
  text('temperature-value', temperature.toFixed(1));
  text('temperature-trend', data.trend || getTemperatureTrend());
  text('humidity-value', String(currentHumidity));
  const percent = Math.max(0, Math.min(100, ((temperature - 16) / 13) * 100));
  const bar = document.getElementById('temperature-bar');
  if (bar) bar.style.width = `${percent}%`;
  const description = temperature < 20 ? 'Ambiente fresco' : temperature > 24 ? 'Ambiente cálido' : 'Ambiente confortable';
  text('climate-description', description);
}

export function initRoom() {
  paintState(getState());
  paintClimate();
  window.addEventListener('smarthome:device', () => paintState(getState()));
  window.addEventListener('smarthome:climate', (event) => paintClimate(event.detail || {}));
}
