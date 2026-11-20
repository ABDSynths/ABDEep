/**
 * Property-based fuzzing (fuzzRoundTrip) y carga de bancos A-H (loadCorpusFromBanks)
 * para RoundTripEquality.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) { module.exports = mod; }
  else if (typeof window !== 'undefined') { window._RTEFuzz = mod; }
  if (typeof globalThis !== 'undefined') { globalThis._RTEFuzz = mod; }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function attachFuzz(api, codec, CONSTS) {
    function mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function randomBytes(rng, len) {
      const out = new Uint8Array(len);
      for (let i = 0; i < len; i++) { out[i] = Math.floor(rng() * 256); }
      return out;
    }

    function fuzzRoundTrip(opts) {
      opts = opts || {};
      const seed = opts.seed !== undefined ? (opts.seed >>> 0) : 0xC0FFEE;
      const iterations = opts.iterations || 100;
      const maxPayload = opts.maxPayload || CONSTS.FUZZ_MAX_PAYLOAD;
      const maxTimeoutMs = opts.maxTimeoutMs !== undefined ? opts.maxTimeoutMs : CONSTS.FUZZ_MAX_TIMEOUT_MS;
      const registry = codec.resolveRegistry(opts);

      const rng = mulberry32(seed);
      const violations = [];
      let passed = 0;
      let failed = 0;
      let maxCaseMs = 0;

      for (let i = 0; i < iterations; i++) {
        const start = Date.now();
        let caseViolation = null;

        const data = randomBytes(rng, CONSTS.UNPACKED_LEN);
        const roundTripped = api.unpack7to8(api.pack8to7(data));
        if (!codec.bytesEqual(roundTripped, data)) {
          caseViolation = { case: i, property: 'codec_invariance', detail: 'unpack7to8(pack8to7(x)) !== x', length: CONSTS.UNPACKED_LEN };
        }

        if (!caseViolation) {
          const anyLen = Math.floor(rng() * maxPayload) + 1;
          const anyPayload = randomBytes(rng, anyLen);
          try {
            const decoded = api.unpack7to8(anyPayload);
            if (decoded.length > CONSTS.UNPACKED_LEN) {
              caseViolation = { case: i, property: 'codec_payload_bound', detail: 'unpack produjo ' + decoded.length + ' bytes (> 242)', length: anyLen };
            }
          } catch (e) {
            caseViolation = { case: i, property: 'codec_throws', detail: String(e), length: anyLen };
          }
        }

        if (!caseViolation && registry && registry.rawToNormalized && registry.normalizedToRaw) {
          const patch = randomBytes(rng, CONSTS.UNPACKED_LEN);
          const unstable = [];
          for (let idx = 0; idx < CONSTS.UNPACKED_LEN; idx++) {
            if (codec.isReservedByte(idx)) { continue; }
            const ids = registry.byOffset && registry.byOffset[idx];
            if (!ids || ids.length === 0) { continue; }
            const p = registry.byId && registry.byId[ids[0]];
            const enumMax = p && p.codecType === 'enum' ? p.enumMax : 255;
            const raw = (patch[idx] & 0xFF) % (enumMax + 1);
            const norm = registry.rawToNormalized(idx, raw);
            const back = registry.normalizedToRaw(idx, norm);
            if (Math.abs(back - raw) > 1) {
              unstable.push({ byteOffset: idx, raw: raw, rebuilt: back });
            }
          }
          if (unstable.length > 0) {
            caseViolation = { case: i, property: 'decode_encode_stability', detail: unstable.slice(0, 5) };
          }
        }

        const caseMs = Date.now() - start;
        if (caseMs > maxCaseMs) { maxCaseMs = caseMs; }
        if (caseMs > maxTimeoutMs) {
          violations.push({ case: i, property: 'timeout', caseMs: caseMs, maxTimeoutMs: maxTimeoutMs });
          failed++;
          continue;
        }
        if (caseViolation) {
          violations.push(caseViolation);
          failed++;
        } else {
          passed++;
        }
      }

      let deterministic = true;
      for (let v = 0; v < violations.length; v++) {
        if (violations[v].property === 'timeout') { deterministic = false; break; }
      }

      return {
        seed: seed,
        iterations: iterations,
        maxPayload: maxPayload,
        maxTimeoutMs: maxTimeoutMs,
        passed: passed,
        failed: failed,
        maxCaseMs: maxCaseMs,
        violations: violations,
        deterministic: deterministic,
      };
    }

    function loadCorpusFromBanks(banksDir, bankLetters) {
      const loadBuiltin = (id) => (typeof require === 'function')
        ? require(id)
        : process.getBuiltinModule(id);
      if (typeof process === 'undefined' || (typeof process.getBuiltinModule !== 'function' && typeof require !== 'function')) {
        throw new Error('loadCorpusFromBanks solo disponible en Node.js');
      }
      const fs = loadBuiltin('fs');
      const path = loadBuiltin('path');
      const letters = bankLetters || ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      const corpus = [];

      for (let b = 0; b < letters.length; b++) {
        const letter = letters[b];
        const filePath = path.join(banksDir, 'Synth Bank ' + letter + '.syx');
        if (!fs.existsSync(filePath)) { continue; }
        const data = fs.readFileSync(filePath);
        let offset = 0;
        while (offset + CONSTS.SYSEX_MSG_LEN <= data.length) {
          const msg = data.slice(offset, offset + CONSTS.SYSEX_MSG_LEN);
          if (msg[0] !== 0xF0 || msg[1] !== 0x00 || msg[2] !== 0x20 || msg[3] !== 0x32) {
            offset += CONSTS.SYSEX_MSG_LEN;
            continue;
          }
          const payload = new Uint8Array(msg.slice(CONSTS.SYSEX_HEADER_LEN, CONSTS.SYSEX_HEADER_LEN + CONSTS.SYSEX_PACKED_LEN));
          corpus.push({
            bank: letter,
            prog: msg[9] & 0x7F,
            unpacked: api.unpack7to8(payload),
            packed: payload,
          });
          offset += CONSTS.SYSEX_MSG_LEN;
        }
      }
      return corpus;
    }

    return {
      fuzzRoundTrip: fuzzRoundTrip,
      mulberry32: mulberry32,
      loadCorpusFromBanks: loadCorpusFromBanks,
    };
  }

  return { attachFuzz: attachFuzz };
});
