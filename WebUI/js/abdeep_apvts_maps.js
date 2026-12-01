/** ABDEep -- js/abdeep_apvts_maps.js
 * Parameter mapping tables & APVTS <-> AbyssMind/UnitKit translation. Strictly < 150 lines. ESLint clean. */

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const LOG_400 = Math.log(400);
const LOG_120 = Math.log(120);

const BOOL_MAP = {
  osc1Saw: 'osc1_saw_enable', osc1Pulse: 'osc1_square_enable',
  oscSync: 'osc_sync_enable', oscKeyReset: 'osc_key_reset', hpfBassBoost: 'hpf_boost_enable',
  lfo1KeySync: 'lfo1_key_sync', lfo2KeySync: 'lfo2_key_sync',
  lfo1ArpSync: 'lfo1_arp_sync', lfo2ArpSync: 'lfo2_arp_sync',
  lfo1ExtMode: 'lfo1_ext_mode', lfo2ExtMode: 'lfo2_ext_mode',
  lfo1TempoSync: 'lfo1_tempo_sync', lfo2TempoSync: 'lfo2_tempo_sync',
  lfo1Pulse25: 'lfo1_pulse25', lfo2Pulse25: 'lfo2_pulse25',
  lfo1Polarity: 'lfo1_polarity', lfo2Polarity: 'lfo2_polarity',
  arpEnable: 'arp_enable', arpHold: 'arp_hold', arpKeySync: 'arp_key_sync',
};

const INT_MAP = {
  osc1PmMode: ['osc1_pm_mode', 1],
  vcfPoleMode: ['vcf_pole_mode', 1], vcfVoicingMode: ['vcf_voicing_mode', 1],
  vcfKorgSubMode: ['vcf_korg_submode', 1], vcfOversample: ['vcf_oversample', 2],
  vcfLfoSelect: ['vcf_lfo_select', 1], vcaMode: ['vca_mode', 1],
};

const NORM_INT_MAP = {
  env1TriggerMode: ['env1_trigger_mode', 4], env2TriggerMode: ['env2_trigger_mode', 4], env3TriggerMode: ['env3_trigger_mode', 4],
  osc1Range: ['osc1_range', 2], osc2Range: ['osc2_range', 2],
  osc1PmSource: ['osc1_pm_source', 6], osc1PwmSource: ['osc1_pwm_source', 5],
  osc2PmSource: ['osc2_pm_source', 6], osc2TpmSource: ['osc2_tpm_source', 5],
  vcfModel: ['vcf_model', 2], vcfMoogSubMode: ['vcf_moog_submode', 2],
  voiceMode: ['voice_mode', 12], notePriority: ['note_priority', 2], triggerMode: ['trigger_mode', 3],
  portaMode: ['porta_mode', 9], lfo1Shape: ['lfo1_shape', 6], lfo2Shape: ['lfo2_shape', 6],
  lfo1SyncDiv: ['lfo1_sync_div', 19], lfo2SyncDiv: ['lfo2_sync_div', 19],
  lfo1KeySyncMode: ['lfo1_keysync_mode', 2], lfo2KeySyncMode: ['lfo2_keysync_mode', 2],
  arpClockDivider: ['arp_clock_divider', 12], arpVelocityGate: ['arp_velocity_gate', 2],
  arpMode: ['arp_mode', 10], arpOctave: ['arp_octave', 3], arpPattern: ['arp_pattern', 64],
};

const UNIT_MAP = {
  osc2Level: 'osc2_level', subLevel: 'sub_level', noiseLevel: 'noise_level',
  osc1PitchMod: 'osc1_pitch_mod', osc2ToneMod: 'osc2_tone_mod', osc2PitchMod: 'osc2_pitch_mod',
  osc1AftertouchPmod: 'osc1_lfo_aftertouch', osc1ModwheelPmod: 'osc1_lfo_modwheel',
  osc2AftertouchPmod: 'osc2_aftertouch_pitch', osc2ModwheelPmod: 'osc2_modwheel_pitch',
  resonance: 'vcf_resonance', vcfEnvDepth: 'vcf_env_depth', vcfEnvVel: 'vcf_env_vel',
  vcfPitchBend: 'vcf_pitch_bend', vcfKeyTrack: 'vcf_key_tracking', vcfAftertouchLfo: 'vcf_aftertouch_lfo',
  vcfModwheelLfo: 'vcf_modwheel_lfo', vcaEnvDepth: 'vca_env_depth', vcaVelSens: 'vca_vel_sens',
  sustain: 'env1_sustain', env2Sustain: 'env2_sustain', env3Sustain: 'env3_sustain',
  env1AttackCurve: 'env1_attack_curve', env1DecayCurve: 'env1_decay_curve', env1SustainCurve: 'env1_sustain_curve', env1ReleaseCurve: 'env1_release_curve',
  env2AttackCurve: 'env2_attack_curve', env2DecayCurve: 'env2_decay_curve', env2SustainCurve: 'env2_sustain_curve', env2ReleaseCurve: 'env2_release_curve',
  env3AttackCurve: 'env3_attack_curve', env3DecayCurve: 'env3_decay_curve', env3SustainCurve: 'env3_sustain_curve', env3ReleaseCurve: 'env3_release_curve',
  lfoDepth: 'vcf_lfo_depth', lfo1Depth: 'lfo1_depth', lfo2Depth: 'lfo2_depth',
  lfo1Delay: 'lfo1_delay', lfo2Delay: 'lfo2_delay', lfo1Slew: 'lfo1_slew', lfo2Slew: 'lfo2_slew',
  lfo1Phase: 'lfo1_mono_mode', lfo2Phase: 'lfo2_mono_mode',
  unisonDetune: 'unison_detune', voiceDrift: 'voice_drift', paramDrift: 'param_drift', driftRate: 'drift_rate',
  globalTune: 'global_tune', transpose: 'transpose',
  arpRate: 'arp_rate', arpGateTime: 'arp_gate_time', arpSwing: 'arp_swing',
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

const SPECIAL_APVTS_KEY = {
  cutoffHz: 'vcf_cutoff', hpfCutoff: 'hpf_cutoff', filterEnvOct: 'vcf_env_depth',
  vcfEnvPolarity: 'vcf_env_polarity', level: 'vca_level', lfo1Bipolar: 'lfo1_polarity', lfo2Bipolar: 'lfo2_polarity',
};

export const EXTRA_ABDEEP_STATE_KEYS = [
  'osc1AftertouchPmod', 'osc1ModwheelPmod', 'osc2AftertouchPmod', 'osc2ModwheelPmod',
  'vcfEnvDepth', 'vcfEnvPolarity', 'vcfAftertouchLfo', 'vcfModwheelLfo',
  'unisonDetune', 'voiceMode', 'notePriority', 'globalTune', 'transpose',
  'lfo1KeySync', 'lfo2KeySync', 'lfo1ExtMode', 'lfo2ExtMode', 'lfo1TempoSync', 'lfo2TempoSync',
  'lfo1Pulse25', 'lfo2Pulse25', 'lfo1Polarity', 'lfo2Polarity', 'lfo1SyncDiv', 'lfo2SyncDiv',
  'lfo1KeySyncMode', 'lfo2KeySyncMode', 'lfo1Delay', 'lfo2Delay', 'lfo1Slew', 'lfo2Slew', 'lfo1Phase', 'lfo2Phase',
  'arpRate', 'arpGateTime', 'arpSwing', 'arpEnable', 'arpHold', 'arpKeySync',
  'arpClockDivider', 'arpVelocityGate', 'arpMode', 'arpOctave', 'arpPattern',
  'env1AttackCurve', 'env1DecayCurve', 'env1SustainCurve', 'env1ReleaseCurve',
  'env2AttackCurve', 'env2DecayCurve', 'env2SustainCurve', 'env2ReleaseCurve',
  'env3AttackCurve', 'env3DecayCurve', 'env3SustainCurve', 'env3ReleaseCurve',
];

export function mapAbyssMindKeyToApvts(key) {
  return BOOL_MAP[key] || INT_MAP[key]?.[0] || NORM_INT_MAP[key]?.[0] || UNIT_MAP[key] || LINEAR_MAP[key]?.[0] || SPECIAL_APVTS_KEY[key] || null;
}

export function toApvts(key, v) {
  if (BOOL_MAP[key]) { return { [BOOL_MAP[key]]: v >= 0.5 ? 1 : 0 }; }
  if (INT_MAP[key]) { return { [INT_MAP[key][0]]: clamp(Math.round(v), 0, INT_MAP[key][1]) }; }
  if (NORM_INT_MAP[key]) { return { [NORM_INT_MAP[key][0]]: clamp(Math.round(v), 0, NORM_INT_MAP[key][1]) / NORM_INT_MAP[key][1] }; }
  if (UNIT_MAP[key]) { return { [UNIT_MAP[key]]: clamp(v, 0, 1) }; }
  if (LINEAR_MAP[key]) {
    const [id, lo, hi] = LINEAR_MAP[key];
    return { [id]: clamp((v - lo) / (hi - lo), 0, 1) };
  }
  if (key === 'cutoffHz') { return { vcf_cutoff: clamp(Math.log(Math.max(v, 50) / 50) / LOG_400, 0, 1) }; }
  if (key === 'hpfCutoff') { return { hpf_cutoff: clamp(Math.log(Math.max(v, 20) / 20) / LOG_120, 0, 1) }; }
  if (key === 'filterEnvOct') { return { vcf_env_depth: clamp(Math.abs(v) / 4, 0, 1), vcf_env_polarity: v >= 0 ? 1 : 0 }; }
  if (key === 'vcfEnvPolarity') { return { vcf_env_polarity: v >= 0.5 ? 1 : 0 }; }
  if (key === 'level') { return { vca_level: v <= -59.5 ? 0 : clamp(Math.pow(10, clamp(v, -60, 0) / 20), 0, 1) }; }
  if (key === 'lfo1Bipolar') { return { lfo1_polarity: v >= 0.5 ? 0 : 1 }; }
  if (key === 'lfo2Bipolar') { return { lfo2_polarity: v >= 0.5 ? 0 : 1 }; }
  return null;
}

export function fromApvts(key, g, defaultsMap) {
  const def = defaultsMap?.get(key) ?? 0;
  if (BOOL_MAP[key]) { const raw = g(BOOL_MAP[key]); return raw === undefined ? def : (raw >= 0.5 ? 1 : 0); }
  if (INT_MAP[key]) { const raw = g(INT_MAP[key][0]); return raw === undefined ? def : clamp(Math.round(raw), 0, INT_MAP[key][1]); }
  if (NORM_INT_MAP[key]) { const [id, mx] = NORM_INT_MAP[key]; const raw = g(id); return raw === undefined ? def : clamp(Math.round(raw * mx), 0, mx); }
  if (UNIT_MAP[key]) { const raw = g(UNIT_MAP[key]); return raw === undefined ? def : clamp(raw, 0, 1); }
  if (LINEAR_MAP[key]) {
    const [id, lo, hi] = LINEAR_MAP[key];
    const raw = g(id);
    return raw === undefined ? def : clamp(lo + clamp(raw, 0, 1) * (hi - lo), lo, hi);
  }
  if (key === 'cutoffHz') { return 50 * Math.pow(400, clamp(g('vcf_cutoff') ?? 0.85, 0, 1)); }
  if (key === 'hpfCutoff') { return 20 * Math.pow(120, clamp(g('hpf_cutoff') ?? 0, 0, 1)); }
  if (key === 'filterEnvOct') { return (g('vcf_env_depth') ?? 0.375) * 4 * ((g('vcf_env_polarity') ?? 1) >= 0.5 ? 1 : -1); }
  if (key === 'vcfEnvPolarity') { const r = g('vcf_env_polarity'); return r === undefined ? 1 : (r >= 0.5 ? 1 : 0); }
  if (key === 'level') {
    const v = clamp(g('vca_level') ?? 0.5, 0, 1);
    return v <= 0.001 ? -60 : clamp(20 * Math.log10(v), -60, 0);
  }
  if (key === 'lfo1Bipolar') { const r = g('lfo1_polarity'); return r === undefined ? 1 : (r < 0.5 ? 1 : 0); }
  if (key === 'lfo2Bipolar') { const r = g('lfo2_polarity'); return r === undefined ? 1 : (r < 0.5 ? 1 : 0); }
  return def;
}
