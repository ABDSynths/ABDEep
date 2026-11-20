// WebUI/js/calibration_store_selectors_validation.js
// Pure param trace & validation summary selectors extracted from calibration_store_selectors.js
// Depends on: calibration_store_selectors.js (getSelectedVoiceSnapshot at call time)

/* eslint-disable no-unused-vars */

function buildParamTrace(paramId, state, paramVoiceMap, _classifyRowFn) {
  const paramIdLower = (paramId || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
  const mapping = (paramVoiceMap || {})[paramIdLower];
  const voice = typeof globalThis.getSelectedVoiceSnapshot === 'function'
    ? globalThis.getSelectedVoiceSnapshot(state)
    : null;
  const engine = state.diagnosticSnapshot?.engine || {};

  const trace = {
    paramId: paramIdLower,
    label: mapping?.label || paramIdLower,
    module: mapping?.module || null,
    intermediate: mapping?.intermediate || false,
    patchValue: null,
    liveValue: null,
    liveVoice: voice ? { ...voice } : null,
    engineState: engine,
    derivedContributions: [],
  };

  if (mapping?.voiceField && voice) {
    trace.liveValue = voice[mapping.voiceField];
  }

  if (paramIdLower === 'vcfenvdepth' && voice) {
    trace.liveValue = voice.env1Value;
    trace.derivedContributions.push(
      { key: 'cutoffFromEnv', value: voice.cutoffFromEnv, unit: 'Hz' },
      { key: 'cutoffFromLfo', value: voice.cutoffFromLfo, unit: 'Hz' },
      { key: 'cutoffFromDrift', value: voice.cutoffFromDrift, unit: 'Hz' },
      { key: 'cutoffFromKeytrack', value: voice.cutoffFromKeytrack, unit: 'Hz' },
    );
  }

  if (paramIdLower === 'vcfpolemode' && voice) {
    trace.liveValue = voice.resonance !== null ? '4-pole (default)' : 'n/a';
  }

  return trace;
}

function buildValidationSummary(state, maps, critParams, classifyRowFn) {
  const patchA = state.selectedPatchA;
  const patchB = state.selectedPatchB;

  const empty = {
    total: 0,
    exact: 0,
    aliasShared: 0,
    stub: 0,
    mismatch: 0,
    info: 0,
    criticalWarnings: [],
  };

  if (!patchA || !patchB) {return empty;}

  const bytesA = Array.isArray(patchA.unpackedBytes) ? patchA.unpackedBytes : [];
  const bytesB = Array.isArray(patchB.unpackedBytes) ? patchB.unpackedBytes : [];
  const paramToByteOffset = maps?.paramToByteOffset || {};
  const byteOffsetToParamIds = maps?.byteOffsetToParamIds || {};

  const summary = { ...empty };
  const seenOffsets = new Set();

  Object.entries(paramToByteOffset).forEach(([paramId, offset]) => {
    if (seenOffsets.has(offset)) {return;}
    seenOffsets.add(offset);

    const rawA = Number.isFinite(bytesA[offset]) ? bytesA[offset] : null;
    const rawB = Number.isFinite(bytesB[offset]) ? bytesB[offset] : null;
    const classifyFn = typeof classifyRowFn === 'function'
      ? classifyRowFn
      : (typeof window._classifyPatchDiffRow === 'function' ? window._classifyPatchDiffRow : () => 'exact');
    const badge = classifyFn(paramId, rawA, rawB);
    summary.total++;
    if (badge === 'exact') {summary.exact++;}
    else if (badge === 'alias-shared') {summary.aliasShared++;}
    else if (badge === 'stub') {summary.stub++;}
    else if (badge === 'mismatch') {summary.mismatch++;}
    else {summary.info++;}

    if ((badge === 'stub' || badge === 'mismatch') && (critParams || new Set()).has(paramId)) {
      summary.criticalWarnings.push({
        paramId,
        offset,
        badge,
        rawA,
        rawB,
      });
    }
  });

  return summary;
}

globalThis.buildParamTrace = buildParamTrace;
globalThis.buildValidationSummary = buildValidationSummary;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    buildParamTrace,
    buildValidationSummary,
  };
}
