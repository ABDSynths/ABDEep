/**
 * ABDEep -- js/abdeep_abyssmind_host.js
 * Bi-directional host adapter connecting ABDEep DualMidiBridge + APVTS store
 * to the single unified abyssMindBlocks SSOT in @abdsynths/shared using ABDEep theme.
 * Strictly < 185 lines.
 */

import {
  ABYSSMIND_PARAM_SPECS,
  AbyssMindModMatrixView,
  createAbyssMindSynthSurface,
} from '@abdsynths/shared/components/synth-engines';
import {
  UnitBindingScope,
  evaluateWhen,
  mountKitSpecCell,
  resolveSpecKey,
  resolveUnitContext,
} from '@abdsynths/shared/components/unit-kit';
import { ABDEEP_UNIT_ID } from './abdeep_unitkit.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const LOG_400 = Math.log(400);
const LOG_120 = Math.log(120);

const BOOL_MAP = {
  osc1Saw: 'osc1_saw_enable', osc1Pulse: 'osc1_square_enable',
  oscSync: 'osc_sync_enable', oscKeyReset: 'osc_key_reset',
  hpfBassBoost: 'hpf_boost_enable', lfo1ArpSync: 'lfo1_arp_sync', lfo2ArpSync: 'lfo2_arp_sync',
};

const INT_MAP = {
  osc1Range: ['osc1_range', 2], osc2Range: ['osc2_range', 2],
  osc1PmMode: ['osc1_pm_mode', 1], osc1PmSource: ['osc1_pm_source', 6],
  osc1PwmSource: ['osc1_pwm_source', 5], osc2PmSource: ['osc2_pm_source', 6],
  osc2TpmSource: ['osc2_tpm_source', 5], vcfModel: ['vcf_model', 2],
  vcfPoleMode: ['vcf_pole_mode', 1], vcfVoicingMode: ['vcf_voicing_mode', 1],
  vcfMoogSubMode: ['vcf_moog_submode', 2], vcfKorgSubMode: ['vcf_korg_submode', 1],
  vcfOversample: ['vcf_oversample', 2], vcfLfoSelect: ['vcf_lfo_select', 1],
  vcaMode: ['vca_mode', 1], env1TriggerMode: ['env1_trigger_mode', 4],
  env2TriggerMode: ['env2_trigger_mode', 4], env3TriggerMode: ['env3_trigger_mode', 4],
  lfo1Shape: ['lfo1_shape', 6], lfo2Shape: ['lfo2_shape', 6],
  triggerMode: ['trigger_mode', 3], portaMode: ['porta_mode', 9],
};

const UNIT_MAP = {
  osc2Level: 'osc2_level', subLevel: 'sub_level', noiseLevel: 'noise_level',
  osc1PitchMod: 'osc1_pitch_mod', osc2ToneMod: 'osc2_tone_mod', osc2PitchMod: 'osc2_pitch_mod',
  resonance: 'vcf_resonance', vcfEnvVel: 'vcf_env_vel', vcfPitchBend: 'vcf_pitch_bend',
  vcfKeyTrack: 'vcf_key_tracking', vcaEnvDepth: 'vca_env_depth', vcaVelSens: 'vca_vel_sens',
  sustain: 'env1_sustain', env2Sustain: 'env2_sustain', env3Sustain: 'env3_sustain',
  lfoDepth: 'vcf_lfo_depth', lfo1Depth: 'lfo1_depth', lfo2Depth: 'lfo2_depth',
  voiceDrift: 'voice_drift', paramDrift: 'param_drift', driftRate: 'drift_rate',
};

const LINEAR_MAP = {
  pulseWidth: ['osc1_pwm_amount', 0.05, 0.95], osc2Pitch: ['osc2_pitch', -12, 12],
  pan: ['vca_pan_spread', -1, 1], attack: ['env1_attack', 0, 10],
  decay: ['env1_decay', 0, 10], release: ['env1_release', 0, 10],
  env2Attack: ['env2_attack', 0, 10], env2Decay: ['env2_decay', 0, 10],
  env2Release: ['env2_release', 0, 10], env3Attack: ['env3_attack', 0, 10],
  env3Decay: ['env3_decay', 0, 10], env3Release: ['env3_release', 0, 10],
  lfoRate: ['lfo1_rate', 0.05, 20], lfo2Rate: ['lfo2_rate', 0.05, 20],
  portaTime: ['global_portamento', 0, 2000], portaOscBal: ['porta_osc_bal', -128, 127],
  pitchBendUp: ['pitch_bend_up', 0, 24], pitchBendDown: ['pitch_bend_down', 0, 24],
};

const SPEC_DEFAULTS = new Map(ABYSSMIND_PARAM_SPECS.map((s) => [s.key, s.defaultValue ?? 0]));

function toApvts(key, v) {
  if (BOOL_MAP[key]) return { [BOOL_MAP[key]]: v >= 0.5 ? 1 : 0 };
  if (INT_MAP[key]) return { [INT_MAP[key][0]]: clamp(Math.round(v), 0, INT_MAP[key][1]) };
  if (UNIT_MAP[key]) return { [UNIT_MAP[key]]: clamp(v, 0, 1) };
  if (LINEAR_MAP[key]) {
    const [id, lo, hi] = LINEAR_MAP[key];
    return { [id]: clamp((v - lo) / (hi - lo), 0, 1) };
  }
  if (key === 'cutoffHz') return { vcf_cutoff: clamp(Math.log(Math.max(v, 50) / 50) / LOG_400, 0, 1) };
  if (key === 'hpfCutoff') return { hpf_cutoff: clamp(Math.log(Math.max(v, 20) / 20) / LOG_120, 0, 1) };
  if (key === 'filterEnvOct') return { vcf_env_depth: clamp(Math.abs(v) / 4, 0, 1), vcf_env_polarity: v >= 0 ? 1 : 0 };
  if (key === 'level') return { vca_level: v <= -59.5 ? 0 : clamp(Math.pow(10, clamp(v, -60, 0) / 20), 0, 1) };
  if (key === 'lfo1Bipolar') return { lfo1_polarity: v >= 0.5 ? 0 : 1 };
  if (key === 'lfo2Bipolar') return { lfo2_polarity: v >= 0.5 ? 0 : 1 };
  return null;
}

function fromApvts(key, g) {
  const def = SPEC_DEFAULTS.get(key) ?? 0;
  if (BOOL_MAP[key]) { const raw = g(BOOL_MAP[key]); return raw === undefined ? def : (raw >= 0.5 ? 1 : 0); }
  if (INT_MAP[key]) { const raw = g(INT_MAP[key][0]); return raw === undefined ? def : clamp(Math.round(raw), 0, INT_MAP[key][1]); }
  if (UNIT_MAP[key]) { const raw = g(UNIT_MAP[key]); return raw === undefined ? def : clamp(raw, 0, 1); }
  if (LINEAR_MAP[key]) {
    const [id, lo, hi] = LINEAR_MAP[key];
    const raw = g(id);
    return raw === undefined ? def : clamp(lo + clamp(raw, 0, 1) * (hi - lo), lo, hi);
  }
  if (key === 'cutoffHz') return 50 * Math.pow(400, clamp(g('vcf_cutoff') ?? 0.85, 0, 1));
  if (key === 'hpfCutoff') return 20 * Math.pow(120, clamp(g('hpf_cutoff') ?? 0, 0, 1));
  if (key === 'filterEnvOct') return (g('vcf_env_depth') ?? 0.375) * 4 * ((g('vcf_env_polarity') ?? 1) >= 0.5 ? 1 : -1);
  if (key === 'level') {
    const v = clamp(g('vca_level') ?? 0.5, 0, 1);
    return v <= 0.001 ? -60 : clamp(20 * Math.log10(v), -60, 0);
  }
  if (key === 'lfo1Bipolar') { const r = g('lfo1_polarity'); return r === undefined ? 1 : (r < 0.5 ? 1 : 0); }
  if (key === 'lfo2Bipolar') { const r = g('lfo2_polarity'); return r === undefined ? 1 : (r < 0.5 ? 1 : 0); }
  return def;
}

export function createAbdeepEngineBridge(bridgeOverride = null, storeOverride = null) {
  const resolveBridge = () => bridgeOverride
    || (typeof window !== 'undefined' && typeof window.getBridge === 'function' ? window.getBridge() : null);
  const resolveStore = () => storeOverride
    || (typeof window !== 'undefined' ? window.parameterStore : null);
  const readRaw = (apvtsKey) => resolveStore()?.get?.(apvtsKey);

  return {
    getDescriptor: () => ({ typeId: 'abyssmind_synth', displayName: 'AbyssMind', supportsDrumMode: false, supportsBankArchives: false }),
    getParam: (key) => fromApvts(key, readRaw),
    getState() {
      const out = {};
      for (const s of ABYSSMIND_PARAM_SPECS) out[s.key] = fromApvts(s.key, readRaw);
      return out;
    },
    setParam(key, value) {
      const b = resolveBridge();
      if (!b || typeof b.setParameter !== 'function') return;
      const mapped = toApvts(key, value);
      if (!mapped) return;
      for (const [apvtsKey, norm] of Object.entries(mapped)) b.setParameter(apvtsKey, norm);
    },
    setModMatrixSlot(slotIdx, slot = {}) {
      const b = resolveBridge();
      if (!b || typeof b.setParameter !== 'function') return;
      const idx = Math.max(0, Math.min(7, Number(slotIdx) || 0)) + 1;
      b.setParameter(`mod_matrix_slot${idx}_src`, Number(slot.source) || 0);
      b.setParameter(`mod_matrix_slot${idx}_dest`, Number(slot.destination) || 0);
      b.setParameter(`mod_matrix_slot${idx}_depth`, clamp(((Number(slot.depth) || 0) + 128) / 255, 0, 1));
    },
    getPresetName: () => 'DeepMind Init',
    listFactoryPresets: () => ['DeepMind Init'],
  };
}

export function mountAbdeepUnifiedSurface(container, options = {}) {
  const { bridge, store, ...rest } = options;
  return createAbyssMindSynthSurface(container, createAbdeepEngineBridge(bridge, store), {
    unitId: ABDEEP_UNIT_ID,
    skin: 'vector',
    ...rest,
  });
}

export function mountAbdeepUnifiedModMatrix(container, options = {}) {
  const { bridge, store, ...rest } = options;
  return new AbyssMindModMatrixView(container, createAbdeepEngineBridge(bridge, store), rest);
}

export function mountAbdeepBlockDrawer(
  container,
  blockSpec = {},
  activeInstance = null,
  bridgeOverride = null,
  storeOverride = null,
  options = {},
) {
  const engBridge = createAbdeepEngineBridge(bridgeOverride, storeOverride);
  const scope = new UnitBindingScope();
  const ctx = resolveUnitContext(ABDEEP_UNIT_ID, options);
  const specs = [...(activeInstance?.expanded || blockSpec.expanded || []), ...(blockSpec.sharedExpanded || [])];
  const cells = [];
  if (container) container.replaceChildren();
  const evalAll = () => {
    const st = engBridge.getState();
    for (const c of cells) {
      const ok = evaluateWhen(c.spec.when, st);
      if (c.spec.whenMode === 'disable') c.cell.classList.toggle('is-disabled', !ok);
      else c.cell.hidden = !ok;
    }
  };
  for (const spec of specs) {
    const res = mountKitSpecCell(container, scope, engBridge, spec, {
      ...options, context: ctx, zone: 'expanded', onParamInput: () => evalAll(),
    });
    if (spec.when && res?.cell) cells.push({ spec, cell: res.cell });
  }
  scope.sync(engBridge.getState(), engBridge);
  evalAll();
  return { scope, specs: specs.map(resolveSpecKey), evaluateConditions: evalAll, destroy: () => { scope.destroy(); container?.replaceChildren(); } };
}

if (typeof window !== 'undefined') {
  window.ABDDeepUnitKit = {
    ...(window.ABDDeepUnitKit || {}),
    createAbdeepEngineBridge,
    mountAbdeepUnifiedSurface,
    mountAbdeepUnifiedModMatrix,
    mountAbdeepBlockDrawer,
  };
}
