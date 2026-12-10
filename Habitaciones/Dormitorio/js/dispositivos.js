const DEFAULT_STATE = {
  light: false,
  fan: false,
  curtains: false,
  tv: false,
  bedsideLamp: false,
  deskLamp: false,
  windowOpen: false
};

const DEVICE_META = {
  light: { label: 'Luz principal', on: 'Encendida', off: 'Apagada' },
  fan: { label: 'Ventilador', on: 'Encendido', off: 'Apagado' },
  curtains: { label: 'Cortinas', on: 'Abiertas', off: 'Cerradas' },
  tv: { label: 'Televisor', on: 'Encendido', off: 'Apagado' },
  bedsideLamp: { label: 'Lámpara de noche', on: 'Encendida', off: 'Apagada' },
  deskLamp: { label: 'Luz de escritorio', on: 'Encendida', off: 'Apagada' },
  windowOpen: { label: 'Ventana', on: 'Abierta', off: 'Cerrada' }
};

function readSavedState() {
  try {
    const saved = JSON.parse(localStorage.getItem('smarthome-device-state') || '{}');
    const normalized = { ...DEFAULT_STATE };
    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      Object.keys(DEFAULT_STATE).forEach((key) => {
        if (typeof saved[key] === 'boolean') normalized[key] = saved[key];
      });
    }
    // Cada sesión comienza con cortinas y ventana cerradas, aunque antes se hayan dejado abiertas.
    normalized.curtains = false;
    normalized.windowOpen = false;
    return normalized;
  } catch {
    return { ...DEFAULT_STATE };
  }
}

let state = readSavedState();
let temperature = 22.4;
let previousTemperature = temperature;
let humidity = 48;
let lastClimateTick = Date.now();

export function getState() {
  return { ...state };
}

export function getDeviceMeta(key) {
  return DEVICE_META[key] || { label: key, on: 'Activo', off: 'Inactivo' };
}

export function getTemperature() {
  return Number(temperature.toFixed(1));
}

export function getHumidity() {
  return Math.round(humidity);
}

export function getTemperatureTrend() {
  const difference = temperature - previousTemperature;
  if (difference > 0.025) return '↑ Aumentando';
  if (difference < -0.025) return '↓ Descendiendo';
  return '— Estable';
}

export function setDevice(key, value, source = 'manual') {
  if (!(key in DEFAULT_STATE)) throw new Error(`Dispositivo desconocido: ${key}`);
  const nextValue = Boolean(value);
  if (state[key] === nextValue) return false;

  state = { ...state, [key]: nextValue };
  try {
    localStorage.setItem('smarthome-device-state', JSON.stringify(state));
  } catch { /* El estado sigue funcionando aunque el almacenamiento esté bloqueado. */ }

  const detail = {
    device: key,
    label: DEVICE_META[key].label,
    value: nextValue,
    stateLabel: nextValue ? DEVICE_META[key].on : DEVICE_META[key].off,
    source,
    timestamp: Date.now()
  };
  window.dispatchEvent(new CustomEvent('smarthome:device', { detail }));
  updateClimate(true);
  return true;
}

export function toggleDevice(key, source = 'manual') {
  return setDevice(key, !state[key], source);
}

function getClimateTarget() {
  // Modelo térmico didáctico: la ventana ventila, el ventilador enfría y
  // las luminarias aportan una pequeña carga térmica.
  const heatFromLights = (state.light ? 0.34 : 0) + (state.bedsideLamp ? 0.12 : 0) + (state.deskLamp ? 0.10 : 0);
  const coolingFromFan = state.fan ? 0.68 : 0;
  const coolingFromWindow = state.windowOpen ? 1.85 : 0;
  const sunlight = state.curtains && state.windowOpen ? 0.16 : 0;
  const heatFromElectronics = state.tv ? 0.18 : 0;
  return 22.4 + heatFromLights + sunlight + heatFromElectronics - coolingFromFan - coolingFromWindow;
}

function updateClimate(force = false) {
  const now = Date.now();
  const elapsed = Math.max(0.5, Math.min(5, (now - lastClimateTick) / 1000));
  lastClimateTick = now;
  previousTemperature = temperature;
  const target = getClimateTarget();
  const targetHumidity = 48 + (state.windowOpen ? 3.5 : 0) - (state.fan ? 1.2 : 0);
  const smoothing = 1 - Math.pow(1 - 0.035, elapsed);
  temperature += (target - temperature) * smoothing;
  humidity += (targetHumidity - humidity) * smoothing;
  temperature = Math.max(16, Math.min(29, temperature));
  humidity = Math.max(30, Math.min(75, humidity));
  if (force || Math.abs(temperature - previousTemperature) >= 0.01) {
    window.dispatchEvent(new CustomEvent('smarthome:climate', {
      detail: { temperature: getTemperature(), humidity: getHumidity(), target: Number(target.toFixed(1)), trend: getTemperatureTrend(), state: getState() }
    }));
  }
}

setInterval(() => updateClimate(), 1500);
