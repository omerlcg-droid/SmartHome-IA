const STORAGE_KEY = 'smarthome-activity-history';
const ICONS = {
  light: '✦', fan: '◉', curtains: '▤', tv: '▣', bedsideLamp: '♨', deskLamp: '⌁', windowOpen: '▧'
};
let entries = [];
let root = null;
let countLabel = null;

function loadEntries() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    return Array.isArray(saved)
      ? saved.filter((item) => item && typeof item.label === 'string' && typeof item.stateLabel === 'string' && Number.isFinite(Number(item.timestamp))).slice(0, 30)
      : [];
  } catch {
    return [];
  }
}

function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, 30))); } catch { /* almacenamiento opcional */ }
}

function timeLabel(timestamp) {
  return new Date(timestamp).toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}

function render() {
  if (!root) return;
  root.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('div');
    empty.className = 'history-empty';
    empty.innerHTML = '<span>◷</span><b>Aún no hay actividad</b><small>Cuando controles un dispositivo, verás aquí el registro.</small>';
    root.append(empty);
  } else {
    entries.slice(0, 12).forEach((entry) => {
      const item = document.createElement('div');
      item.className = 'history-item';
      const icon = document.createElement('span');
      icon.className = 'history-item-icon';
      icon.textContent = ICONS[entry.device] || '✧';
      const copy = document.createElement('div');
      copy.className = 'history-item-copy';
      const title = document.createElement('b');
      title.textContent = `${entry.label}: ${entry.stateLabel}`;
      const subtitle = document.createElement('small');
      subtitle.textContent = `Origen: ${entry.sourceLabel}`;
      copy.append(title, subtitle);
      const time = document.createElement('span');
      time.className = 'history-time';
      time.textContent = timeLabel(entry.timestamp);
      item.append(icon, copy, time);
      root.append(item);
    });
  }
  if (countLabel) countLabel.textContent = `${entries.length} ${entries.length === 1 ? 'evento registrado' : 'eventos registrados'}`;
}

const SOURCE_LABELS = {
  manual: 'panel manual', gesture: 'gesto de mano', audio: 'aplausos',
  automation: 'automatización', training: 'entrenamiento'
};

export function initHistory() {
  root = document.getElementById('history-list');
  countLabel = document.getElementById('history-count');
  entries = loadEntries();
  render();
  window.addEventListener('smarthome:device', (event) => {
    const detail = event.detail || {};
    if (!detail.device || !detail.label || !detail.stateLabel) return;
    entries.unshift({
      device: detail.device,
      label: detail.label,
      stateLabel: detail.stateLabel,
      sourceLabel: SOURCE_LABELS[detail.source] || detail.source,
      timestamp: detail.timestamp || Date.now()
    });
    entries = entries.slice(0, 30);
    persist();
    render();
  });
  document.getElementById('clear-history')?.addEventListener('click', () => {
    entries = [];
    persist();
    render();
    window.dispatchEvent(new CustomEvent('smarthome:toast', { detail: { message: 'Historial limpiado.', type: 'info' } }));
  });
}
