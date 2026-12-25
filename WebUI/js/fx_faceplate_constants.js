/**
 * ABD Eep — fx_faceplate_constants.js
 * Mapeos de algoritmo FX y de parámetros del motor DSP.
 * Extraído de fx_faceplate_modal.js (B9c).
 */

export const DEEPMIND_TO_ALGO = Object.freeze({
  39: 'space_echo',
  17: 'bbd_chorus',
  36: 'bbd_chorus',
  11: 'flanger',
  31: 'fair_comp',
  30: 'midas_eq',
  8: 'mood_filter',
  58: 'saturation',
  13: 'stereo_delay',
  53: 'zita',
  10: 'stereo_chorus',
});

/**
 * Mapeo semántico de los parámetros nombrados de las faceplates de ABDShared
 * a los 12 parámetros de hardware reales (P1..P12) del motor DSP de ABDEep.
 */
export const DEEPMIND_FX_PARAM_MAP = Object.freeze({
  space_echo: {
    mode: 1, rate: 2, time: 2, intensity: 3, fb: 3, bass: 4, treble: 5,
    echoVol: 6, reverbVol: 6, reverb: 6,
  },
  mood_filter: {
    lfoRate: 1, speed: 1, depth: 2, reso: 3, resonance: 3, cutoff: 4,
    mode: 5, filterType: 5, wave: 7, envAmt: 8, drive: 11,
  },
  fair_comp: {
    mode: 1, inGain: 2, thresh: 3, threshold: 3, timeConst: 4,
    dcBias: 5, makeup: 6, outGain: 6, sidechainHpf: 7,
  },
  midas_eq: {
    lowGain: 1, lowFreq: 2, midGain: 3, midFreq: 4, midQ: 5,
    hiMidGain: 6, hiMidFreq: 7, hiMidQ: 8, hiGain: 9, hiFreq: 10,
  },
  bbd_chorus: {
    mode: 1, rate: 2, depth: 3, wear: 4, noise: 4,
  },
  flanger: {
    rate: 1, depth: 2, manual: 4, width: 9, fb: 12,
  },
  zita: {
    size: 1, decay: 2, damp: 3, preDelay: 4,
  },
  stereo_delay: {
    time: 2, mode: 3, spread: 6, damp: 8, fb: 10,
  },
  saturation: {
    drive: 1, tone: 2, bias: 3, level: 4,
  },
  stereo_chorus: {
    rate: 1, widthL: 2, widthR: 3, delayL: 4, delayR: 5,
    chorusMix: 6, loCut: 7, hiCut: 8, phase: 9, wave: 10, spread: 11,
  },
  rack_amp: {
    preAmp: 1, buzz: 2, punch: 3, crunch: 4, drive: 5,
    level: 6, lowEq: 7, highEq: 8, cab: 9,
  },
});

export const DEEPMIND_SPACE_ECHO_NAMES = Object.freeze([
  '1: Echo 1 (H1)', '2: Echo 2 (H2)', '3: Echo 3 (H3)', '4: Echo 1+2',
  '5: Echo 1 + Rev', '6: Echo 2 + Rev', '7: Echo 3 + Rev', '8: Echo 1+2 + Rev',
  '9: Echo 1+3 + Rev', '10: Echo 2+3 + Rev', '11: Echo All + Rev', '12: Reverb Only'
]);
