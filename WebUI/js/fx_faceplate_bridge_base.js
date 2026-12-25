/**
 * ABD Eep — fx_faceplate_bridge_base.js
 * Parte base de DeepMindFxSlotBridge: ciclo de vida, estado, bypass y ducking.
 * Extraído de fx_faceplate_modal.js (B9c).
 */

import { getFxDescriptor } from '@abdsynths/shared/components';
import { getCanonicalParamsForEffect } from './fx_canonical_params.js';
import { DEEPMIND_TO_ALGO, DEEPMIND_FX_PARAM_MAP } from './fx_faceplate_constants.js';

export class DeepMindFxSlotBridgeBase {
  constructor(slotIdx, algoId, effectName, typeId) {
    this.slotIdx = slotIdx;
    this.algoId = algoId;
    this.effectName = effectName;
    this.typeId = typeId;
    this.desc = getFxDescriptor(algoId);

    if (this.typeId === 0) {
      this.desc = {
        ...this.desc,
        name: 'Bypass (Sin Efecto // 0% CPU)',
        badge: 'BYP',
        presets: [],
        params: [],
      };
    } else {
      const canonicalParams = getCanonicalParamsForEffect(typeId);
      if (canonicalParams && canonicalParams.length > 0) {
        this.desc = {
          ...this.desc,
          params: canonicalParams.map((p, idx) => ({
            key: p.key || `p${idx + 1}`,
            label: (p.label || `PARAM ${idx + 1}`).toUpperCase(),
            defaultValue: 0.5,
          })),
        };
      } else {
        const tableApi = typeof window !== 'undefined' ? window._fxSlotTableApi : null;
        const fila = tableApi && typeof tableApi.filaDeTipo === 'function' ? tableApi.filaDeTipo(typeId) : null;
        const totalContrato = fila ? fila.total : 0;
        if (totalContrato > 0 && (!this.desc.params || this.desc.params.length < totalContrato)) {
          const expanded = [];
          for (let i = 1; i <= totalContrato; i++) {
            const existing = this.desc.params && this.desc.params[i - 1];
            expanded.push(existing || {
              key: `p${i}`,
              label: `PARAM ${i}`,
              defaultValue: 0.5,
            });
          }
          this.desc = { ...this.desc, params: expanded };
        }
      }
    }

    if (this.typeId !== 39 && this.typeId !== 36 && this.typeId !== 53) {
      this.desc.useGeneric = true;
    }
    this.listeners = new Set();
    this._savedTypeId = typeId > 0 ? typeId : 10;
    this.state = {};
    for (const p of (this.desc.params || [])) {
      this.state[p.key] = p.defaultValue ?? 0.5;
    }
    this.state.mix = 1.0;
    this.state.mode = 3;

    this._bridgeParamCallback = (paramId, val) => this._handleBackendParamChanged(paramId, val);
    if (typeof window !== 'undefined' && typeof window.getBridge === 'function') {
      const b = window.getBridge();
      if (b && typeof b.onParameterChanged === 'function') {
        b.onParameterChanged(this._bridgeParamCallback);
      }
    }
  }

  getDescriptor() {
    return this.desc;
  }

  getSampleRate() {
    return 48000;
  }

  subscribe(listener) {
    if (typeof listener === 'function') {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }
    return () => {};
  }

  onStateChange(listener) {
    return this.subscribe(listener);
  }

  dispose() {
    if (this._bridgeParamCallback && typeof window !== 'undefined' && typeof window.getBridge === 'function') {
      const b = window.getBridge();
      if (b && typeof b.offParameterChanged === 'function') {
        b.offParameterChanged(this._bridgeParamCallback);
      }
    }
    this._bridgeParamCallback = null;
    this.listeners.clear();
  }

  isBypassed() {
    const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
    if (!bridge || typeof window._readFxParamValue !== 'function') {return false;}
    const offsetType = this.slotIdx === 1 ? 166 : (this.slotIdx === 2 ? 179 : (this.slotIdx === 3 ? 192 : 205));
    const val = window._readFxParamValue(`fx${this.slotIdx}_type`, offsetType, 0.0);
    return Math.round(val * 49.0) === 0;
  }

  setBypass(bypassed) {
    const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
    if (!bridge) {return;}
    if (bypassed) {
      if (this.typeId > 0) {this._savedTypeId = this.typeId;}
      bridge.setParameter(`fx${this.slotIdx}_type`, 0.0);
    } else {
      const restoreId = this._savedTypeId || 10;
      bridge.setParameter(`fx${this.slotIdx}_type`, restoreId / 49.0);
    }
    if (typeof window.syncFxModalUIFromState === 'function') {
      window.syncFxModalUIFromState();
    }
  }

  getDucking() {
    return { enabled: false, amount: 0.6 };
  }

  setDucking() {}

  _handleBackendParamChanged(paramId, val) {
    if (!paramId) {return;}
    const slotPrefix = `fx${this.slotIdx}_`;
    if (!paramId.startsWith(slotPrefix)) {return;}
    const sub = paramId.substring(slotPrefix.length);

    if (sub.startsWith('param')) {
      const pIdx = parseInt(sub.substring(5), 10);
      if (pIdx >= 1 && pIdx <= 12) {
        const params = this.desc.params || [];
        const pMeta = params[pIdx - 1];
        const key = pMeta ? pMeta.key : `p${pIdx}`;
        this.state[key] = val;

        const algoMap = DEEPMIND_FX_PARAM_MAP[this.algoId];
        if (algoMap) {
          for (const [k, mappedIdx] of Object.entries(algoMap)) {
            if (mappedIdx === pIdx) {
              if (k === 'mode') {
                if (this.algoId === 'space_echo') {
                  this.state.mode = Math.min(11, Math.max(0, Math.round(val * 11)));
                } else if (this.algoId === 'mood_filter' || this.algoId === 'bbd_chorus' || this.algoId === 'fair_comp') {
                  this.state.mode = Math.min(3, Math.max(0, Math.round(val * 3)));
                } else {
                  this.state.mode = val;
                }
                const presetSel = document.getElementById('fx-modal-presets');
                if (presetSel) {
                  presetSel.value = String(this.state.mode);
                }
              } else {
                this.state[k] = val;
              }
            }
          }
        }

        this.listeners.forEach((cb) => {
          try { cb({ ...this.state }); } catch {}
        });

        if (window._faceplateModalInstance?.activeInstance?.syncFromBridge) {
          window._faceplateModalInstance.activeInstance.syncFromBridge();
        }
      }
    } else if (sub === 'gain' || sub === 'mix') {
      this.state.mix = val;
      this.listeners.forEach((cb) => {
        try { cb({ ...this.state }); } catch {}
      });
      const mixSlider = document.getElementById('fx-modal-mix');
      if (mixSlider) {mixSlider.value = String(val);}
      const mixValEl = document.getElementById('fx-modal-mix-val');
      if (mixValEl) {mixValEl.textContent = `${Math.round(val * 100)}%`;}
    } else if (sub === 'type') {
      const newTypeId = Math.round(val * 49.0);
      if (newTypeId !== this.typeId && typeof window.openFxFaceplateModal === 'function') {
        window.openFxFaceplateModal(this.slotIdx);
      }
    }
  }
}
