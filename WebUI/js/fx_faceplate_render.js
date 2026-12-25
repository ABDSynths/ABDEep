/**
 * ABD Eep — fx_faceplate_render.js
 * Helpers de render de presets y estado de faceplate FX.
 * Extraído de fx_faceplate_modal.js (B9c).
 */

import { DEEPMIND_SPACE_ECHO_NAMES } from './fx_faceplate_constants.js';

export { DEEPMIND_SPACE_ECHO_NAMES };

/**
 * Devuelve los presets disponibles para el algoritmo/ranura actual.
 * @param {object} bridge - instancia del puente de la ranura
 * @returns {Array<{id, name, preset}>}
 */
export function getPresets(bridge) {
  if (!bridge) {return [];}
  if (bridge.algoId === 'space_echo' || bridge.typeId === 39) {
    return DEEPMIND_SPACE_ECHO_NAMES.map((name, idx) => ({ id: idx, name, index: idx }));
  }

  const allPresets = typeof window._loadAllFxPresets === 'function' ? window._loadAllFxPresets() : [];
  const resolveId = (typeof window.getFxPresetEffectId === 'function')
    ? window.getFxPresetEffectId
    : (p) => (p.type <= 1.0 ? Math.round(p.type * 56.0) : Math.round(p.type));

  const presets = [];
  allPresets.forEach((p, idx) => {
    if (resolveId(p) === bridge.typeId) {
      presets.push({ id: idx, name: p.name || `Preset ${idx + 1}`, preset: p });
    }
  });
  return presets;
}

/**
 * Devuelve el índice de preset seleccionado actualmente.
 * @param {object} bridge - instancia del puente de la ranura
 * @returns {number} índice de preset o -1
 */
export function getPresetIndex(bridge) {
  if (!bridge) {return -1;}
  if (bridge.algoId === 'space_echo' || bridge.typeId === 39) {
    return Math.min(11, Math.max(0, Math.round(bridge.getParam('mode') || 0)));
  }
  const sel = document.querySelector(`.fx-preset-select[data-slot="${bridge.slotIdx}"]`);
  if (sel && sel.value !== '') {
    return parseInt(sel.value, 10);
  }
  return -1;
}

/**
 * Devuelve el nombre del preset seleccionado actualmente.
 * @param {object} bridge - instancia del puente de la ranura
 * @returns {string} nombre del preset
 */
export function getPresetName(bridge) {
  if (!bridge) {return '';}
  if (bridge.algoId === 'space_echo' || bridge.typeId === 39) {
    const idx = getPresetIndex(bridge);
    return DEEPMIND_SPACE_ECHO_NAMES[idx] || '';
  }
  const sel = document.querySelector(`.fx-preset-select[data-slot="${bridge.slotIdx}"]`);
  if (sel && sel.selectedIndex >= 0 && sel.options[sel.selectedIndex]) {
    return sel.options[sel.selectedIndex].text;
  }
  return '';
}

/**
 * Carga un preset por índice en la ranura del puente.
 * @param {object} bridge - instancia del puente de la ranura
 * @param {number} presetIdx - índice del preset
 */
export function loadPreset(bridge, presetIdx) {
  if (!bridge) {return;}
  if (bridge.algoId === 'space_echo' || bridge.typeId === 39) {
    if (presetIdx >= 0 && presetIdx <= 11) {
      bridge.setParam('mode', presetIdx);
      return;
    }
  }
  if (typeof window._applyFxPresetToSlot === 'function') {
    window._applyFxPresetToSlot(bridge.slotIdx, presetIdx);
  } else if (typeof window.applyFxPreset === 'function') {
    const allPresets = typeof window._loadAllFxPresets === 'function' ? window._loadAllFxPresets() : [];
    const preset = allPresets[presetIdx];
    if (preset) {
      window.applyFxPreset(preset, bridge.slotIdx);
    }
  }
  const sel = document.querySelector(`.fx-preset-select[data-slot="${bridge.slotIdx}"]`);
  if (sel && sel.value !== String(presetIdx)) {
    sel.value = String(presetIdx);
  }
  const modalSel = document.getElementById('fx-modal-presets');
  if (modalSel && modalSel.value !== String(presetIdx)) {
    modalSel.value = String(presetIdx);
  }
  bridge.getState();
  bridge.listeners.forEach((cb) => {
    try { cb(bridge.state); } catch { /* ignore */ }
  });
}

/**
 * Carga un preset de fábrica por índice (alias de loadPreset).
 * @param {object} bridge - instancia del puente de la ranura
 * @param {number} idx - índice del preset
 */
export function loadFactoryPreset(bridge, idx) {
  loadPreset(bridge, idx);
}
