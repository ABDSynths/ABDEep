/**
 * @file roundtrip_equality.js
 * @purpose Fase 4 (plan v3.2 §5) — Ensamblador UMD para la batería de igualdad
 *          de round-trip en 3 niveles + fuzzing acotado.
 *
 * UMD: window.RoundTripEquality (navegador) / module.exports (Node).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else if (typeof window !== 'undefined') { window.RoundTripEquality = api; }
  else { root.RoundTripEquality = api; }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
  'use strict';

  const resolveMod = (name) => {
    if (root && root[name]) { return root[name]; }
    if (typeof window !== 'undefined' && window[name]) { return window[name]; }
    if (typeof globalThis !== 'undefined' && globalThis[name]) { return globalThis[name]; }
    return null;
  };

  const codecMod = resolveMod('_RTECodec');
  const levelsMod = resolveMod('_RTELevels');
  const fuzzMod = resolveMod('_RTEFuzz');

  if (!codecMod || !levelsMod || !fuzzMod) {
    throw new Error('roundtrip_equality.js requires _RTECodec, _RTELevels and _RTEFuzz loaded first');
  }

  const CONSTS = codecMod.CONSTS;
  const api = {};

  const codec = codecMod.attachCodec(api);
  const levels = levelsMod.attachLevels(api, codec, CONSTS);
  const fuzz = fuzzMod.attachFuzz(api, codec, CONSTS);

  Object.assign(api, {
    UNPACKED_LEN: CONSTS.UNPACKED_LEN,
    SYSEX_MSG_LEN: CONSTS.SYSEX_MSG_LEN,
    SYSEX_HEADER_LEN: CONSTS.SYSEX_HEADER_LEN,
    SYSEX_PACKED_LEN: CONSTS.SYSEX_PACKED_LEN,
    NAME_START: CONSTS.NAME_START,
    NAME_END: CONSTS.NAME_END,
    TAIL_START: CONSTS.TAIL_START,
    TAIL_END: CONSTS.TAIL_END,
    FUZZ_MAX_PAYLOAD: CONSTS.FUZZ_MAX_PAYLOAD,
    FUZZ_MAX_TIMEOUT_MS: CONSTS.FUZZ_MAX_TIMEOUT_MS,
    EXACT: CONSTS.EXACT,
    CANONICAL: CONSTS.CANONICAL,
    SEMANTIC: CONSTS.SEMANTIC,
    KNOWN_EXCEPTION: CONSTS.KNOWN_EXCEPTION,
    NO_MATCH: CONSTS.NO_MATCH,
    unpack7to8: codec.unpack7to8,
    pack8to7: codec.pack8to7,
    rawCodecEqual: codec.rawCodecEqual,
    semanticEqual: levels.semanticEqual,
    hardwareCanonicalEqual: levels.hardwareCanonicalEqual,
    classifyCorpusMatch: levels.classifyCorpusMatch,
    fuzzRoundTrip: fuzz.fuzzRoundTrip,
    mulberry32: fuzz.mulberry32,
    loadCorpusFromBanks: fuzz.loadCorpusFromBanks,
  });

  return api;
});
