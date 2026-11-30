/**
 * ABD Eep -- fx_faceplate_modal.js
 * Universal 19'' Detailed Effect Edit Faceplate Modal Dialog adapter for ABDEep.
 * Connects FxFaceplateModal from @abdsynths/shared/components with ABDEep's synth bridge.
 */

import {
  attachCoverPopup,
  buildFxCoverPopupData,
  FxFaceplateModal,
  FxTopologyDiagram,
  findAlgorithmByFxId,
  getFxDescriptor,
  hideCoverHoverPopover,
  openFxPicker,
} from '@abdsynths/shared/components';
import { getCanonicalParamsForEffect } from './fx_canonical_params.js';

export const DEEPMIND_TO_ALGO = Object.freeze({
  39: 'space_echo',   // Space Echo
  17: 'bbd_chorus',   // Chorus-D
  36: 'bbd_chorus',   // BBD Chorus
  11: 'flanger',      // Stereo Flanger
  31: 'fair_comp',    // Fair Comp
  30: 'midas_eq',     // Midas EQ
  8:  'mood_filter',  // Mood Filter
  58: 'saturation',   // Saturation
  13: 'stereo_delay', // Stereo Delay
  53: 'zita',         // Zita Reverb
  10: 'stereo_chorus',// Stereo Chorus (Boss CE-1)
});

/**
 * Mapeo semántico de los parámetros nombrados de las faceplates de ABDShared
 * a los 12 parámetros de hardware reales (P1..P12) del motor DSP de ABDEep.
 */
export const DEEPMIND_FX_PARAM_MAP = Object.freeze({
  space_echo: {
    mode: 1,       // P1: Mode (0..4 cabezales / presets)
    rate: 2,       // P2: Repeat Rate (Time)
    time: 2,
    intensity: 3,  // P3: Intensity (Feedback)
    fb: 3,
    bass: 4,       // P4: Bass EQ
    treble: 5,     // P5: Treble EQ
    echoVol: 6,    // P6: Echo / Reverb Vol
    reverbVol: 6,
    reverb: 6,
  },
  mood_filter: {
    lfoRate: 1,    // P1: LFO Speed
    speed: 1,
    depth: 2,      // P2: LFO Depth
    reso: 3,       // P3: Resonance
    resonance: 3,
    cutoff: 4,     // P4: BaseFreq (Cutoff Frequency)
    mode: 5,       // P5: FilterType (0=6dB, 1=12dB, 2=18dB, 3=24dB)
    filterType: 5,
    wave: 7,       // P7: LFO WaveShape
    envAmt: 8,     // P8: EnvMod Depth
    drive: 11,     // P11: Preamp Drive
  },
  fair_comp: {
    mode: 1,       // P1: Mode (Left/Right, Mid/Side)
    inGain: 2,     // P2: Input Gain LM
    thresh: 3,     // P3: Threshold LM
    threshold: 3,
    timeConst: 4,  // P4: Time Constant (Attack/Release)
    dcBias: 5,     // P5: DC Bias / Ratio
    makeup: 6,     // P6: Output Gain LM
    outGain: 6,
    sidechainHpf: 7, // P7: SC HPF / Bias Balance
  },
  midas_eq: {
    lowGain: 1,    // P1: LoShelfGain
    lowFreq: 2,    // P2: LoShelfFreq
    midGain: 3,    // P3: LoMidGain
    midFreq: 4,    // P4: LoMidFreq
    midQ: 5,       // P5: LoMidQ
    hiMidGain: 6,  // P6: HiMidGain
    hiMidFreq: 7,  // P7: HiMidFreq
    hiMidQ: 8,     // P8: HiMidQ
    hiGain: 9,     // P9: HiShelfGain
    hiFreq: 10,    // P10: HiShelfFreq
  },
  bbd_chorus: {
    mode: 1,       // P1: Mode (0=Off, 1=Chorus I, 2=Chorus II, 3=Chorus I+II)
    rate: 2,       // P2: Rate
    depth: 3,      // P3: Depth
    wear: 4,       // P4: Wear / Hiss
    noise: 4,
  },
  flanger: {
    rate: 1,       // P1: Rate
    depth: 2,      // P2: Depth L
    manual: 4,     // P4: BaseDelay L
    width: 9,      // P9: Stereo Phase
    fb: 12,        // P12: Feedback (Resonance)
  },
  zita: {
    size: 1,       // P1: Size
    decay: 2,      // P2: Decay Time
    damp: 3,       // P3: HF Damping
    preDelay: 4,   // P4: PreDelay
  },
  stereo_delay: {
    time: 2,       // P2: Time
    mode: 3,       // P3: Mode
    spread: 6,     // P6: Offset / Spread
    damp: 8,       // P8: HiCut
    fb: 10,        // P10: Feedback L
  },
  saturation: {
    drive: 1,      // P1: Drive
    tone: 2,       // P2: Tone
    bias: 3,       // P3: Bias
    level: 4,      // P4: Level
  },
  stereo_chorus: {
    rate: 1,       // P1: Speed / Rate
    widthL: 2,     // P2: Width L
    widthR: 3,     // P3: Width R
    delayL: 4,     // P4: Delay L
    delayR: 5,     // P5: Delay R
    chorusMix: 6,  // P6: Chorus Mix
    loCut: 7,      // P7: LoCut
    hiCut: 8,      // P8: HiCut
    phase: 9,      // P9: Phase
    wave: 10,      // P10: Wave
    spread: 11,    // P11: Spread
  },
  rack_amp: {
    preAmp: 1,     // P1: PreAmp
    buzz: 2,       // P2: Buzz
    punch: 3,      // P3: Punch
    crunch: 4,     // P4: Crunch
    drive: 5,      // P5: Drive
    level: 6,      // P6: Level
    lowEq: 7,      // P7: LowEQ
    highEq: 8,     // P8: HighEQ
    cab: 9,        // P9: Cabinet
  },
});

export class DeepMindFxSlotBridge {
  constructor(slotIdx, algoId, effectName, typeId) {
    this.slotIdx = slotIdx;
    this.algoId = algoId;
    this.effectName = effectName;
    this.typeId = typeId;
    this.desc = getFxDescriptor(algoId);

    // Si es Bypass (ID 0), no hay mandos activos
    if (this.typeId === 0) {
      this.desc = {
        ...this.desc,
        name: 'Bypass (Sin Efecto // 0% CPU)',
        badge: 'BYP',
        presets: [],
        params: [],
      };
    } else {
      // Obtener la definición canónica de parámetros de hardware para este efecto (1..12)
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
        // Fallback a conteo de contrato si no estuviese en la tabla canónica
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

    // Para cualquier efecto donde la faceplate gráfica especializada no cubra todos los mandos de hardware,
    // utilizar GenericFxFaceplate para renderizar el 100% de los mandos en paridad con el rack.
    // Solo RE-201 (39), BBD Chorus (36) y Zita Reverb (53) tienen faceplates bespoke con paridad exacta.
    if (this.typeId !== 39 && this.typeId !== 36 && this.typeId !== 53) {
      this.desc.useGeneric = true;
    }

    this.listeners = new Set();
    this._savedTypeId = typeId > 0 ? typeId : 10; // Default to Chorus if bypass
    this.state = {};
    for (const p of (this.desc.params || [])) {
      this.state[p.key] = p.defaultValue ?? 0.5;
    }
    this.state.mix = 1.0;
    this.state.mode = 3;

    // Enlace reactivo bidireccional con la capa de abstracción (SysEx, NRPN, CC, DSP, Presets)
    this._bridgeParamCallback = (paramId, val) => {
      this._handleBackendParamChanged(paramId, val);
    };
    if (typeof window !== 'undefined' && typeof window.getBridge === 'function') {
      const b = window.getBridge();
      if (b && typeof b.onParameterChanged === 'function') {
        b.onParameterChanged(this._bridgeParamCallback);
      }
    }
  }

  _handleBackendParamChanged(paramId, val) {
    if (!paramId) return;
    const slotPrefix = `fx${this.slotIdx}_`;
    if (!paramId.startsWith(slotPrefix)) return;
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

        this.listeners.forEach(cb => {
          try { cb({ ...this.state }); } catch {}
        });

        if (window._faceplateModalInstance?.activeInstance?.syncFromBridge) {
          window._faceplateModalInstance.activeInstance.syncFromBridge();
        }
      }
    } else if (sub === 'gain' || sub === 'mix') {
      this.state.mix = val;
      this.listeners.forEach(cb => {
        try { cb({ ...this.state }); } catch {}
      });
      const mixSlider = document.getElementById('fx-modal-mix');
      if (mixSlider) mixSlider.value = String(val);
      const mixValEl = document.getElementById('fx-modal-mix-val');
      if (mixValEl) mixValEl.textContent = `${Math.round(val * 100)}%`;
    } else if (sub === 'type') {
      const newTypeId = Math.round(val * 49.0);
      if (newTypeId !== this.typeId && typeof window.openFxFaceplateModal === 'function') {
        window.openFxFaceplateModal(this.slotIdx);
      }
    }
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

  onStateChange(listener) {
    return this.subscribe(listener);
  }

  getDescriptor() {
    return this.desc;
  }

  getSampleRate() {
    return 48000;
  }

  isBypassed() {
    const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
    if (!bridge || typeof window._readFxParamValue !== 'function') return false;
    const offsetType = this.slotIdx === 1 ? 166 : (this.slotIdx === 2 ? 179 : (this.slotIdx === 3 ? 192 : 205));
    const val = window._readFxParamValue(`fx${this.slotIdx}_type`, offsetType, 0.0);
    return Math.round(val * 49.0) === 0;
  }

  setBypass(bypassed) {
    const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
    if (!bridge) return;
    if (bypassed) {
      if (this.typeId > 0) this._savedTypeId = this.typeId;
      bridge.setParameter(`fx${this.slotIdx}_type`, 0.0);
    } else {
      const restoreId = this._savedTypeId || 10;
      bridge.setParameter(`fx${this.slotIdx}_type`, restoreId / 49.0);
    }
    if (typeof window.syncFxModalUIFromState === 'function') {
      window.syncFxModalUIFromState();
    }
  }

  _keyToParamIndex(key) {
    if (!key) return 0;
    const match = typeof key === 'string' && key.match(/^p(\d+)$/i);
    if (match) return parseInt(match[1], 10);

    const params = this.desc.params || [];
    const idx = params.findIndex(p => p.key === key || (typeof p.key === 'string' && p.key.toLowerCase() === key.toLowerCase()));
    if (idx >= 0) return idx + 1;

    const algoMap = DEEPMIND_FX_PARAM_MAP[this.algoId];
    if (algoMap && algoMap[key] !== undefined) {
      return algoMap[key];
    }
    return 0;
  }

  getParam(key) {
    if (typeof window._readFxParamValue !== 'function') return this.state[key] ?? 0.5;
    const paramIdx = this._keyToParamIndex(key);
    if (paramIdx >= 1 && paramIdx <= 12) {
      const offsetParam = this.slotIdx === 1 ? 167 : (this.slotIdx === 2 ? 180 : (this.slotIdx === 3 ? 193 : 206));
      const rawVal = window._readFxParamValue(`fx${this.slotIdx}_param${paramIdx}`, offsetParam + paramIdx - 1, 0.5);

      if (key === 'mode') {
        if (this.algoId === 'space_echo') return Math.min(11, Math.max(0, Math.round(rawVal * 11)));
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
    this.listeners.forEach(cb => {
      try { cb(curState); } catch { /* ignore */ }
    });
  }

  getDucking() {
    return { enabled: false, amount: 0.6 };
  }

  setDucking() {
    // ABDEep hardware slots handle routing directly
  }

  getPresets() {
    if (this.algoId === 'space_echo' || this.typeId === 39) {
      const modeNames = [
        '1: Echo 1 (H1)', '2: Echo 2 (H2)', '3: Echo 3 (H3)', '4: Echo 1+2',
        '5: Echo 1 + Rev', '6: Echo 2 + Rev', '7: Echo 3 + Rev', '8: Echo 1+2 + Rev',
        '9: Echo 1+3 + Rev', '10: Echo 2+3 + Rev', '11: Echo All + Rev', '12: Reverb Only'
      ];
      return modeNames.map((name, idx) => ({ id: idx, name, index: idx }));
    }

    const allPresets = typeof window._loadAllFxPresets === 'function' ? window._loadAllFxPresets() : [];
    const resolveId = (typeof window.getFxPresetEffectId === 'function')
      ? window.getFxPresetEffectId
      : (p) => (p.type <= 1.0 ? Math.round(p.type * 56.0) : Math.round(p.type));

    const presets = [];
    allPresets.forEach((p, idx) => {
      if (resolveId(p) === this.typeId) {
        presets.push({
          id: idx,
          name: p.name || `Preset ${idx + 1}`,
          preset: p
        });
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
      const names = [
        '1: Echo 1 (H1)', '2: Echo 2 (H2)', '3: Echo 3 (H3)', '4: Echo 1+2',
        '5: Echo 1 + Rev', '6: Echo 2 + Rev', '7: Echo 3 + Rev', '8: Echo 1+2 + Rev',
        '9: Echo 1+3 + Rev', '10: Echo 2+3 + Rev', '11: Echo All + Rev', '12: Reverb Only'
      ];
      return names[idx] || '';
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
    this.listeners.forEach(cb => {
      try { cb(this.state); } catch { /* ignore */ }
    });
  }

  loadFactoryPreset(idx) {
    this.loadPreset(idx);
  }

  subscribe(listener) {
    if (typeof listener === 'function') {
      this.listeners.add(listener);
      return () => this.listeners.delete(listener);
    }
    return () => {};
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
}

let _faceplateModalInstance = null;

function readSlotFxTypeId(slot) {
  const sel = document.querySelector(`.fx-type-select[data-slot="${slot}"]`);
  if (sel && sel.value !== '') {
    return parseInt(sel.value, 10);
  }
  if (typeof window._readFxParamValue === 'function') {
    const offsetType = slot === 1 ? 166 : (slot === 2 ? 179 : (slot === 3 ? 192 : 205));
    return Math.round(window._readFxParamValue(`fx${slot}_type`, offsetType, 0.0) * 49.0);
  }
  return 0;
}

export function openFxFaceplateModal(slotIdx) {
  hideCoverHoverPopover();
  const slot = Number(slotIdx) || 1;
  const typeId = readSlotFxTypeId(slot);

  // Si el efecto está en bypass (typeId <= 0 o no válido), no hay faceplate que editar ni modal que abrir
  if (!typeId || typeId <= 0 || isNaN(typeId)) {
    return false;
  }

  const effectName = (window.FX_TYPE_NAMES && window.FX_TYPE_NAMES[typeId]) || 'Effect';
  const foundAlgo = typeof findAlgorithmByFxId === 'function' ? findAlgorithmByFxId(typeId) : null;
  const algoId = DEEPMIND_TO_ALGO[typeId] || foundAlgo?.id || 'generic';

  if (!_faceplateModalInstance) {
    _faceplateModalInstance = new FxFaceplateModal({
      getSampleRate: () => 48000
    });
  }
  if (typeof window !== 'undefined') {
    window._faceplateModalInstance = _faceplateModalInstance;
  }

  const slotBridge = new DeepMindFxSlotBridge(slot, algoId, effectName, typeId);
  _faceplateModalInstance.open(slot - 1, algoId, '', slotBridge);
  return true;
}

let _fxTopologyDiagramInstance = null;

export function updateFxRoutingDiagram(topo) {
  const container = document.getElementById('fx-routing-diagram-container');
  if (!container) return;

  const act = [1, 2, 3, 4].map(slot => {
    const sel = document.querySelector(`.fx-type-select[data-slot="${slot}"]`);
    if (sel) {
      return parseInt(sel.value, 10) !== 0;
    }
    if (typeof window._readFxParamValue === 'function') {
      const offsetType = slot === 1 ? 166 : (slot === 2 ? 179 : (slot === 3 ? 192 : 205));
      const val = window._readFxParamValue(`fx${slot}_type`, offsetType, 0.0);
      return Math.round(val * 49.0) !== 0;
    }
    return true;
  });

  const routingSelect = document.getElementById('fx-routing-select');
  const activeTopo = topo !== undefined ? Number(topo) : (routingSelect ? parseInt(routingSelect.value, 10) : 0);

  if (!_fxTopologyDiagramInstance || _fxTopologyDiagramInstance.container !== container) {
    _fxTopologyDiagramInstance = new FxTopologyDiagram(container, {
      topology: activeTopo,
      slotActivity: act,
      labels: ['1', '2', '3', '4'],
      showLimiter: true,
      showCardHeader: true,
    });
  } else {
    _fxTopologyDiagramInstance.setSlotActivity(act);
    _fxTopologyDiagramInstance.setTopology(activeTopo);
  }
}

export function bindAbdeepFxArtCoverPopups() {
  for (let slot = 1; slot <= 4; slot++) {
    const card = document.getElementById(`fx${slot}-art-card`);
    if (!card) {
      continue;
    }
    const target = card.querySelector('.fx-slot-thumb-frame') || card;
    attachCoverPopup(target, () => {
      const typeId = readSlotFxTypeId(slot);
      if (!typeId || typeId <= 0 || isNaN(typeId)) {
        return null;
      }
      const foundAlgo = typeof findAlgorithmByFxId === 'function' ? findAlgorithmByFxId(typeId) : null;
      const algoId = DEEPMIND_TO_ALGO[typeId] || foundAlgo?.id || 'generic';
      const effectName = (window.FX_TYPE_NAMES && window.FX_TYPE_NAMES[typeId]) || foundAlgo?.name || 'Effect';
      const artwork = typeof window.getFxModelArtwork === 'function' ? window.getFxModelArtwork(typeId) : (foundAlgo?.image || '');
      return buildFxCoverPopupData(
        { ...(foundAlgo || {}), id: algoId, fxId: typeId, name: effectName, image: artwork },
        { extraPills: [`FX${slot}`] }
      );
    }, { click: false });
  }
}

if (typeof window !== 'undefined') {
  window.openFxFaceplateModal = openFxFaceplateModal;
  window.openFxPicker = openFxPicker;
  window.bindAbdeepFxArtCoverPopups = bindAbdeepFxArtCoverPopups;
  window._faceplateModalInstance = _faceplateModalInstance;
  window.updateFxRoutingDiagram = updateFxRoutingDiagram;

  if (typeof document !== 'undefined') {
    const initFxViews = () => {
      updateFxRoutingDiagram();
      bindAbdeepFxArtCoverPopups();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initFxViews);
    } else {
      initFxViews();
    }
  }
}
