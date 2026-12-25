/**
 * @purpose Parámetros canónicos de efectos de amplificador y misceláneos (Rack Amp, Edison, Dual Pitch, Vocoder, Bonsai, Shelf Filter, Saturation)
 * Extracted from fx_canonical_params.js (B9b).
 */

export const FX_CANONICAL_PARAMS_AMP_MISC = {
  7: {
    id: 7,
    name: 'Rack Amp',
    paramCount: 9,
    params: [
      { key: 'preAmp', label: 'PRE-AMP' },
      { key: 'buzz', label: 'BUZZ' },
      { key: 'punch', label: 'PUNCH' },
      { key: 'crunch', label: 'CRUNCH' },
      { key: 'drive', label: 'DRIVE' },
      { key: 'level', label: 'LEVEL' },
      { key: 'lowEq', label: 'LOW EQ' },
      { key: 'highEq', label: 'HIGH EQ' },
      { key: 'cab', label: 'CABINET' },
    ],
  },
  19: {
    id: 19,
    name: 'Edison EX1',
    paramCount: 8,
    params: [
      { key: 'inputGain', label: 'INPUT GAIN' },
      { key: 'balance', label: 'BALANCE' },
      { key: 'spread', label: 'STEREO SPREAD' },
      { key: 'lmfSpread', label: 'LMF SPREAD' },
      { key: 'lmfFreq', label: 'LMF FREQ' },
      { key: 'centerDist', label: 'CENTER DIST' },
      { key: 'outputGain', label: 'OUTPUT GAIN' },
      { key: 'bypass', label: 'CORRELATION' },
    ],
  },
  29: {
    id: 29,
    name: 'Dual Pitch',
    paramCount: 12,
    params: [
      { key: 'semi1', label: 'Semi1' },
      { key: 'cent1', label: 'Cent1' },
      { key: 'delay1', label: 'Delay1' },
      { key: 'gain1', label: 'Gain1' },
      { key: 'pan1', label: 'Pan1' },
      { key: 'mix', label: 'Mix' },
      { key: 'semi2', label: 'Semi2' },
      { key: 'cent2', label: 'Cent2' },
      { key: 'delay2', label: 'Delay2' },
      { key: 'gain2', label: 'Gain2' },
      { key: 'pan2', label: 'Pan2' },
      { key: 'hiCut', label: 'HiCut' },
    ],
  },
  49: {
    id: 49,
    name: 'MB Vocoder',
    paramCount: 6,
    params: [
      { key: 'mix', label: 'DRY / WET' },
      { key: 'bands', label: 'BAND COUNT' },
      { key: 'attack', label: 'ENV ATTACK' },
      { key: 'release', label: 'ENV RELEASE' },
      { key: 'formant', label: 'FORMANT SHIFT' },
      { key: 'modSrc', label: 'MOD SOURCE' },
    ],
  },
  55: {
    id: 55,
    name: 'Bonsai',
    paramCount: 5,
    params: [
      { key: 'pitch', label: 'PITCH SHIFT' },
      { key: 'lofi', label: 'LO-FI CRUSH' },
      { key: 'drive', label: 'DRIVE' },
      { key: 'wow', label: 'WOW & FLUTTER' },
      { key: 'mix', label: 'DRY / WET' },
    ],
  },
  60: {
    id: 60,
    name: 'Shelf Filter',
    paramCount: 3,
    params: [
      { key: 'lowGain', label: 'LOW SHELF' },
      { key: 'highGain', label: 'HIGH SHELF' },
      { key: 'freq', label: 'CROSSOVER' },
    ],
  },
};
