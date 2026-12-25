/**
 * ABD Eep — fx_faceplate_bridge_io.js
 * Métodos de E/S de parámetros de DeepMindFxSlotBridge (getParam/setParam/_keyToParamIndex/getState).
 * Extraído de fx_faceplate_modal.js (B9c).
 */

import { DeepMindFxSlotBridgeBase } from './fx_faceplate_bridge_base.js';
import { DEEPMIND_FX_PARAM_MAP, DEEPMIND_SPACE_ECHO_NAMES } from './fx_faceplate_constants.js';

export class DeepMindFxSlotBridgeIO extends DeepMindFxSlotBridgeBase {
  _keyToParamIndex(key) {
    if (!key) {return 0;}
    const match = typeof key === 'string' && key.match(/^p(\d+)$/i);
    if (match) {return parseInt(match[1], 10);}

    const params = this.desc.params || [];
    const idx = params.findIndex(p => p.key === key || (typeof p.key === 'string' && p.key.toLowerCase() === key.toLowerCase()));
    if (idx >= 0) {return idx + 1;}

    const algoMap = DEEPMIND_FX_PARAM_MAP[this.algoId];
    if (algoMap && algoMap[key] !== undefined) {
      return algoMap[key];
    }
    return 0;
  }

  getParam(key) {
    if (typeof window._readFxParamValue !== 'function') {return this.state[key] ?? 0.5;}
    const paramIdx = this._keyToParamIndex(key);
    if (paramIdx >= 1 && paramIdx <= 12) {
      const offsetParam = this.slotIdx === 1 ? 167 : (this.slotIdx === 2 ? 180 : (this.slotIdx === 3 ? 193 : 206));
      const rawVal = window._readFxParamValue(`fx${this.slotIdx}_param${paramIdx}`, offsetParam + paramIdx - 1, 0.5);

      if (key === 'mode') {
        if (this.algoId === 'space_echo') {return Math.min(11, Math.max(0, Math.round(rawVal * 11)));}
        if (this.algoId === 'mood_filter' || this.algoId === 'bbd_chorus' || this.algoId === 'fair_comp') {
          return Math.min(3, Math.max(0, Math.round(rawVal * 3)));
        }
      }
      return rawVal;
    }
    if (key === 'mix' || key === 'gain') {
      const offsetGain = this.slotIdx === 1 ? 218 : (this.slotIdx === 2 ? 219 : (this.slotIdx === 3 ? 220 : 221));
      return window._readFxParamValue(`fx${this.slotIdx}_gain`, offsetGain, 1.0);
    }
    return this.state[key] ?? 0.5;
  }

  setParam(key, val) {
    let normalizedVal = Number(val);
    if (key === 'mode') {
      if (this.algoId === 'space_echo') {
        normalizedVal = Math.max(0, Math.min(11, Math.round(normalizedVal))) / 11.0;
      } else if (this.algoId === 'mood_filter' || this.algoId === 'bbd_chorus' || this.algoId === 'fair_comp') {
        normalizedVal = Math.max(0, Math.min(3, Math.round(normalizedVal))) / 3.0;
      } else {
        normalizedVal = Math.max(0, Math.min(1, normalizedVal));
      }
    } else if (key !== 'syncDivision') {
      normalizedVal = Math.max(0, Math.min(1, normalizedVal));
    }
    this.state[key] = key === 'syncDivision' ? Number(val) : (key === 'mode' ? Number(val) : normalizedVal);

    const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
    if (bridge) {
      const paramIdx = this._keyToParamIndex(key);
      if (paramIdx >= 1 && paramIdx <= 12) {
        bridge.setParameter(`fx${this.slotIdx}_param${paramIdx}`, normalizedVal);
        if (window._fxSlotKnobsApi && typeof window._fxSlotKnobsApi.repintar === 'function') {
          window._fxSlotKnobsApi.repintar(this.slotIdx);
        }
      } else if (key === 'mix' || key === 'gain') {
        bridge.setParameter(`fx${this.slotIdx}_gain`, normalizedVal);
        if (typeof window._setGainSliderPos === 'function') {
          const offsetGain = this.slotIdx === 1 ? 218 : (this.slotIdx === 2 ? 219 : (this.slotIdx === 3 ? 220 : 221));
          window._setGainSliderPos(`fx${this.slotIdx}_gain`, offsetGain);
        }
      }
    }
    const curState = {};
    for (const p of (this.desc.params || [])) {
      curState[p.key] = this.getParam(p.key);
    }
    curState.mix = this.getParam('mix');
    curState.mode = this.getParam('mode');
    this.listeners.forEach((cb) => {
      try { cb(curState); } catch { /* ignore */ }
    });
  }

  getState() {
    for (const p of (this.desc.params || [])) {
      this.state[p.key] = this.getParam(p.key);
    }
    this.state.mix = this.getParam('mix');
    if (DEEPMIND_FX_PARAM_MAP[this.algoId]?.mode !== undefined) {
      this.state.mode = this.getParam('mode');
    }
    return { ...this.state };
  }

  getPresets() {
    if (this.algoId === 'space_echo' || this.typeId === 39) {
      return DEEPMIND_SPACE_ECHO_NAMES.map((name, idx) => ({ id: idx, name, index: idx }));
    }

    const allPresets = typeof window._loadAllFxPresets === 'function' ? window._loadAllFxPresets() : [];
    const resolveId = (typeof window.getFxPresetEffectId === 'function')
      ? window.getFxPresetEffectId
      : (p) => (p.type <= 1.0 ? Math.round(p.type * 56.0) : Math.round(p.type));

    const presets = [];
    allPresets.forEach((p, idx) => {
      if (resolveId(p) === this.typeId) {
        presets.push({ id: idx, name: p.name || `Preset ${idx + 1}`, preset: p });
      }
    });
    return presets;
  }

  getPresetIndex() {
    if (this.algoId === 'space_echo' || this.typeId === 39) {
      return Math.min(11, Math.max(0, Math.round(this.getParam('mode') || 0)));
    }
    const sel = document.querySelector(`.fx-preset-select[data-slot="${this.slotIdx}"]`);
    if (sel && sel.value !== '') {
      return parseInt(sel.value, 10);
    }
    return -1;
  }

  getPresetName() {
    if (this.algoId === 'space_echo' || this.typeId === 39) {
      const idx = this.getPresetIndex();
      return DEEPMIND_SPACE_ECHO_NAMES[idx] || '';
    }
    const sel = document.querySelector(`.fx-preset-select[data-slot="${this.slotIdx}"]`);
    if (sel && sel.selectedIndex >= 0 && sel.options[sel.selectedIndex]) {
      return sel.options[sel.selectedIndex].text;
    }
    return '';
  }

  loadPreset(presetIdx) {
    if (this.algoId === 'space_echo' || this.typeId === 39) {
      if (presetIdx >= 0 && presetIdx <= 11) {
        this.setParam('mode', presetIdx);
        return;
      }
    }
    if (typeof window._applyFxPresetToSlot === 'function') {
      window._applyFxPresetToSlot(this.slotIdx, presetIdx);
    } else if (typeof window.applyFxPreset === 'function') {
      const allPresets = typeof window._loadAllFxPresets === 'function' ? window._loadAllFxPresets() : [];
      const preset = allPresets[presetIdx];
      if (preset) {
        window.applyFxPreset(preset, this.slotIdx);
      }
    }
    const sel = document.querySelector(`.fx-preset-select[data-slot="${this.slotIdx}"]`);
    if (sel && sel.value !== String(presetIdx)) {
      sel.value = String(presetIdx);
    }
    const modalSel = document.getElementById('fx-modal-presets');
    if (modalSel && modalSel.value !== String(presetIdx)) {
      modalSel.value = String(presetIdx);
    }
    this.getState();
    this.listeners.forEach((cb) => {
      try { cb(this.state); } catch { /* ignore */ }
    });
  }

  loadFactoryPreset(idx) {
    this.loadPreset(idx);
  }
}
