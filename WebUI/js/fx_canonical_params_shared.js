/**
 * @purpose Parámetros canónicos de efectos compartidos/varios (Bypass, Flang Verb, Chorus Verb, Delay Verb, Combulator, FreeVerb, Shelf Filter, Akai Derived)
 * Extracted from fx_canonical_params.js (B9b).
 */

export const FX_CANONICAL_PARAMS_SHARED = {
  0: {
    id: 0,
    name: 'Bypass',
    paramCount: 0,
    params: [
    ],
  },
  23: {
    id: 23,
    name: 'Flang Verb',
    paramCount: 12,
    params: [
      { key: 'speed', label: 'Speed' },
      { key: 'depth', label: 'Depth' },
      { key: 'delay', label: 'Delay' },
      { key: 'phase', label: 'Phase' },
      { key: 'feed', label: 'Feed' },
      { key: 'balance', label: 'Balance' },
      { key: 'preDelay', label: 'PreDelay' },
      { key: 'decay', label: 'Decay' },
      { key: 'size', label: 'Size' },
      { key: 'damping', label: 'Damping' },
      { key: 'loCut', label: 'LoCut' },
      { key: 'mix', label: 'Mix' },
    ],
  },
  24: {
    id: 24,
    name: 'Chorus Verb',
    paramCount: 12,
    params: [
      { key: 'speed', label: 'Speed' },
      { key: 'depth', label: 'Depth' },
      { key: 'delay', label: 'Delay' },
      { key: 'phase', label: 'Phase' },
      { key: 'wave', label: 'Wave' },
      { key: 'balance', label: 'Balance' },
      { key: 'preDelay', label: 'PreDelay' },
      { key: 'decay', label: 'Decay' },
      { key: 'size', label: 'Size' },
      { key: 'damping', label: 'Damping' },
      { key: 'loCut', label: 'LoCut' },
      { key: 'mix', label: 'Mix' },
    ],
  },
  25: {
    id: 25,
    name: 'Delay Verb',
    paramCount: 12,
    params: [
      { key: 'time', label: 'Time' },
      { key: 'pattern', label: 'Pattern' },
      { key: 'feedHC', label: 'FeedHC' },
      { key: 'feedback', label: 'Feedback' },
      { key: 'xFeed', label: 'X-Feed' },
      { key: 'balance', label: 'Balance' },
      { key: 'preDelay', label: 'PreDelay' },
      { key: 'decay', label: 'Decay' },
      { key: 'size', label: 'Size' },
      { key: 'damping', label: 'Damping' },
      { key: 'loCut', label: 'LoCut' },
      { key: 'mix', label: 'Mix' },
    ],
  },
  48: {
    id: 48,
    name: 'Combulator',
    paramCount: 5,
    params: [
      { key: 'mix', label: 'DRY / WET' },
      { key: 'delayL', label: 'DELAY L' },
      { key: 'delayR', label: 'DELAY R' },
      { key: 'feedback', label: 'FEEDBACK' },
      { key: 'damp', label: 'DAMPING' },
    ],
  },
  57: {
    id: 57,
    name: 'FreeVerb Reverb',
    paramCount: 4,
    params: [
      { key: 'roomSize', label: 'ROOM SIZE' },
      { key: 'damp', label: 'DAMPING' },
      { key: 'width', label: 'STEREO WIDTH' },
      { key: 'mix', label: 'DRY / WET' },
    ],
  },
  58: {
    id: 58,
    name: 'Saturation',
    paramCount: 1,
    params: [
      { key: 'drive', label: 'TAPE DRIVE' },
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
  62: {
    id: 62,
    name: 'Akai Derived Chorus',
    paramCount: 3,
    params: [
      { key: 'rate', label: 'RATE' },
      { key: 'depth', label: 'DEPTH' },
      { key: 'spread', label: 'SPREAD' },
    ],
  },
  63: {
    id: 63,
    name: 'Akai Derived Delay',
    paramCount: 4,
    params: [
      { key: 'time', label: 'TIME' },
      { key: 'feedback', label: 'FEEDBACK' },
      { key: 'damping', label: 'DAMPING' },
      { key: 'mode', label: 'MODE' },
    ],
  },
  64: {
    id: 64,
    name: 'Akai S2000 Delay (derived)',
    paramCount: 7,
    params: [
      { key: 'time', label: 'TIME' },
      { key: 'scale', label: 'TIME SCALE' },
      { key: 'feedback', label: 'FEEDBACK' },
      { key: 'damping', label: 'DAMPING' },
      { key: 'rate', label: 'LFO RATE' },
      { key: 'depth', label: 'LFO DEPTH' },
      { key: 'mode', label: 'MODE' },
    ],
  },
};
