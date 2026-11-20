// WebUI/js/calibration_store_selectors.js
// Pure selector functions extracted from calibration_store.js (createCalibrationStore factory)
// Each function takes state (or specific data) and returns derived data — no side effects, no closure.
// Depends on: calibration_store_utils.js (for deepClone, nowIso, classifyRow, CRITICAL_PARAM_IDS, etc.)

/* eslint-disable no-unused-vars */

// ────────────────────────────────────────────────────────────
// Diagnostic snapshot selectors
// ────────────────────────────────────────────────────────────

function getSelectedVoiceSnapshot(state) {
  const snap = state.diagnosticSnapshot;
  if (!snap || !Array.isArray(snap.voices)) {return null;}
  return snap.voices[state.selectedVoiceIndex] || null;
}

function getCurrentWorkflowItem(state) {
  const idx = state.workflowSession.currentIndex;
  return state.bankRunItems[idx] || null;
}

function buildEngineRows(snap) {
  if (!snap) {return [];}
  return [
    { key: 'pitchBend', label: 'Pitch Bend', value: snap.engine.pitchBend },
    { key: 'modWheel', label: 'Mod Wheel', value: snap.engine.modWheel },
    { key: 'aftertouch', label: 'Aftertouch', value: snap.engine.aftertouch },
    { key: 'sustainPedal', label: 'Sustain Pedal', value: snap.engine.sustainPedal },
    { key: 'peakLevel', label: 'Peak Level', value: snap.engine.peakLevel },
  ];
}

function buildEffectiveRows(voice) {
  if (!voice) {return [];}

  const rows = [
    {
      module: 'VCF',
      key: 'effectiveCutoffHz',
      label: 'VCF Effective Cutoff',
      value: voice.effectiveCutoffHz,
      supported: voice.effectiveCutoffHz !== null,
      contractVerified: true,
    },
    {
      module: 'VCF',
      key: 'resonance',
      label: 'VCF Resonance',
      value: voice.resonance,
      supported: voice.resonance !== null,
      contractVerified: true,
    },
    {
      module: 'HPF',
      key: 'hpfCutoffHz',
      label: 'HPF Cutoff',
      value: voice.hpfCutoffHz,
      supported: voice.hpfCutoffHz !== null,
      contractVerified: true,
    },
    {
      module: 'HPF',
      key: 'hpfBassBoostActive',
      label: 'HPF Bass Boost',
      value: voice.hpfBassBoostActive,
      supported: true,
      contractVerified: true,
    },
    {
      module: 'Drift',
      key: 'driftOsc1Pitch',
      label: 'Drift OSC1 Pitch',
      value: voice.driftOsc1Pitch,
      supported: voice.driftOsc1Pitch !== null,
      contractVerified: true,
    },
    {
      module: 'Drift',
      key: 'driftOsc2Pitch',
      label: 'Drift OSC2 Pitch',
      value: voice.driftOsc2Pitch,
      supported: voice.driftOsc2Pitch !== null,
      contractVerified: true,
    },
    {
      module: 'Drift',
      key: 'driftVcfCutoff',
      label: 'Drift VCF Cutoff',
      value: voice.driftVcfCutoff,
      supported: voice.driftVcfCutoff !== null,
      contractVerified: true,
    },
    {
      module: 'Drift',
      key: 'driftVcfResonance',
      label: 'Drift VCF Resonance',
      value: voice.driftVcfResonance,
      supported: voice.driftVcfResonance !== null,
      contractVerified: true,
    },
    {
      module: 'Drift',
      key: 'driftEnvTime',
      label: 'Drift Env Time',
      value: voice.driftEnvTime,
      supported: voice.driftEnvTime !== null,
      contractVerified: true,
    },
  ];

  return rows.filter((row) => row.supported);
}

function buildVoiceSummaryRows(voice) {
  if (!voice) {return [];}

  return [
    { key: 'active', label: 'Active', value: voice.active },
    { key: 'midiNote', label: 'MIDI Note', value: voice.midiNote },
    { key: 'velocity', label: 'Velocity', value: voice.velocity },
    { key: 'detuneSemitones', label: 'Detune', value: voice.detuneSemitones },
    { key: 'panPosition', label: 'Pan Base', value: voice.panPosition },
    { key: 'panEffective', label: 'Pan Effective', value: voice.panEffective },
    { key: 'modPan', label: 'Pan Mod', value: voice.modPan },
    { key: 'modOsc1DetuneSemitones', label: 'OSC1 Mod Detune', value: voice.modOsc1DetuneSemitones },
    { key: 'modOsc2DetuneSemitones', label: 'OSC2 Mod Detune', value: voice.modOsc2DetuneSemitones },
  ];
}

// Export to globalThis for cross-file access (browser <script> + Node.js/Vitest)
// Note: buildParamTrace & buildValidationSummary are in calibration_store_selectors_validation.js
globalThis.getSelectedVoiceSnapshot = getSelectedVoiceSnapshot;
globalThis.getCurrentWorkflowItem = getCurrentWorkflowItem;
globalThis.buildEngineRows = buildEngineRows;
globalThis.buildEffectiveRows = buildEffectiveRows;
globalThis.buildVoiceSummaryRows = buildVoiceSummaryRows;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    getSelectedVoiceSnapshot,
    getCurrentWorkflowItem,
    buildEngineRows,
    buildEffectiveRows,
    buildVoiceSummaryRows,
    buildParamTrace: globalThis.buildParamTrace,
    buildValidationSummary: globalThis.buildValidationSummary,
  };
}
