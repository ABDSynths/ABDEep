/**
 * Nivel 2 (semanticEqual) y Nivel 3a (hardwareCanonicalEqual / classifyCorpusMatch)
 * para RoundTripEquality.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) { module.exports = mod; }
  else if (typeof window !== 'undefined') { window._RTELevels = mod; }
  if (typeof globalThis !== 'undefined') { globalThis._RTELevels = mod; }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  function attachLevels(api, codec, CONSTS) {
    function semanticEqual(aInput, bInput, opts) {
      opts = opts || {};
      const tolerance = opts.tolerance !== undefined ? opts.tolerance : 1 / 255;
      const registry = codec.resolveRegistry(opts);

      const result = {
        level: 2,
        classification: 'semantic',
        equal: false,
        mismatches: [],
        ignoredBytes: [],
        checkedBytes: 0,
        reencodeStable: true,
        registryAvailable: !!registry,
      };

      const a = codec.toUnpacked(aInput, opts);
      if (a.error) { result.error = 'a:' + a.error; return result; }
      const b = codec.toUnpacked(bInput, opts);
      if (b.error) { result.error = 'b:' + b.error; return result; }

      if (!registry) {
        let rawMismatch = 0;
        for (let i = 0; i < CONSTS.UNPACKED_LEN; i++) {
          if (codec.isReservedByte(i)) { result.ignoredBytes.push(i); continue; }
          result.checkedBytes++;
          if (a.unpacked[i] !== b.unpacked[i]) { rawMismatch++; }
        }
        result.equal = rawMismatch === 0;
        result.classification = result.equal ? 'semantic' : 'mismatch';
        return result;
      }

      for (let idx = 0; idx < CONSTS.UNPACKED_LEN; idx++) {
        const ids = registry.byOffset && registry.byOffset[idx];
        const hasParam = ids && ids.length > 0;
        if (codec.isReservedByte(idx) || !hasParam) {
          result.ignoredBytes.push(idx);
          continue;
        }
        result.checkedBytes++;

        const rawA = a.unpacked[idx] & 0xFF;
        const rawB = b.unpacked[idx] & 0xFF;
        const normA = registry.rawToNormalized ? registry.rawToNormalized(idx, rawA) : rawA / 255;
        const normB = registry.rawToNormalized ? registry.rawToNormalized(idx, rawB) : rawB / 255;

        if (Math.abs(normA - normB) > tolerance) {
          result.classification = 'mismatch';
          result.mismatches.push({
            byteOffset: idx,
            paramIds: ids.slice(),
            rawA: rawA,
            rawB: rawB,
            normA: normA,
            normB: normB,
          });
        }

        if (registry.normalizedToRaw) {
          const p = registry.byId && registry.byId[ids[0]];
          const enumMax = p && p.codecType === 'enum' ? p.enumMax : 255;
          if (rawA <= enumMax && Math.abs(registry.normalizedToRaw(idx, normA) - rawA) > 1) {
            result.reencodeStable = false;
          }
          if (rawB <= enumMax && Math.abs(registry.normalizedToRaw(idx, normB) - rawB) > 1) {
            result.reencodeStable = false;
          }
        }
      }

      result.equal = result.mismatches.length === 0;
      return result;
    }

    function classifyCorpusMatch(targetUnpacked, entry, opts) {
      opts = opts || {};

      if (opts.knownExceptions && Array.isArray(opts.knownExceptions)) {
        for (let k = 0; k < opts.knownExceptions.length; k++) {
          const ex = opts.knownExceptions[k];
          if (ex.bank === entry.bank && ex.prog === entry.prog) {
            return { classification: CONSTS.KNOWN_EXCEPTION, reason: ex.reason || 'known exception' };
          }
        }
      }

      if (codec.bytesEqual(targetUnpacked, entry.unpacked)) {
        const targetPos = opts.targetHeader;
        const samePosition = targetPos &&
          (targetPos.bankLetter === entry.bank || targetPos.bank === entry.bank) &&
          targetPos.prog === entry.prog;
        if (samePosition) {
          return { classification: CONSTS.EXACT, reason: 'byte-identical unpacked patch at the declared position' };
        }
        return { classification: CONSTS.CANONICAL, reason: 'byte-identical unpacked patch (position header differs or absent)' };
      }

      if (!opts.skipSemantic) {
        const sem = api.semanticEqual(targetUnpacked, entry.unpacked, opts);
        if (sem.equal) {
          return { classification: CONSTS.SEMANTIC, reason: 'semantically equal (parameters match within tolerance)' };
        }
      }

      return { classification: CONSTS.NO_MATCH, reason: 'no correspondence in corpus' };
    }

    function hardwareCanonicalEqual(targetInput, corpus, opts) {
      opts = opts || {};
      const registry = codec.resolveRegistry(opts);

      let t;
      if (targetInput && targetInput.unpacked) {
        t = { unpacked: codec.toBytes(targetInput.unpacked) };
        if (targetInput.bank !== undefined && targetInput.prog !== undefined) {
          const bankRef = targetInput.bank;
          const bankNum = (typeof bankRef === 'string' && bankRef.length > 0)
            ? ((bankRef.toUpperCase().charCodeAt(0) - 65) & 0x07)
            : (Number(bankRef) & 0x07);
          t.header = {
            bank: bankNum,
            bankLetter: String.fromCharCode(65 + bankNum),
            prog: Number(targetInput.prog) & 0x7F,
          };
        }
      } else {
        t = codec.toUnpacked(targetInput, opts);
      }
      if (t.error) {
        return { matches: [], best: CONSTS.NO_MATCH, bestMatch: null, error: t.error, corpusSize: 0, knownExceptionApplied: false };
      }

      const matches = [];
      for (let i = 0; i < corpus.length; i++) {
        const entry = corpus[i];
        const m = classifyCorpusMatch(t.unpacked, entry, {
          registry: registry,
          knownExceptions: opts.knownExceptions,
          tolerance: opts.tolerance,
          skipSemantic: !!opts.skipSemantic,
          targetHeader: t.header || null,
        });
        m.bank = entry.bank;
        m.prog = entry.prog;
        matches.push(m);
      }

      const rank = {};
      rank[CONSTS.EXACT] = 4;
      rank[CONSTS.CANONICAL] = 3;
      rank[CONSTS.SEMANTIC] = 2;
      rank[CONSTS.KNOWN_EXCEPTION] = 1;
      rank[CONSTS.NO_MATCH] = 0;

      let best = CONSTS.NO_MATCH;
      let bestMatch = null;
      for (let j = 0; j < matches.length; j++) {
        if (rank[matches[j].classification] > rank[best]) {
          best = matches[j].classification;
          bestMatch = matches[j];
        }
      }

      return {
        matches: matches,
        best: best,
        bestMatch: bestMatch,
        knownExceptionApplied: best === CONSTS.KNOWN_EXCEPTION,
        corpusSize: corpus.length,
      };
    }

    return {
      semanticEqual: semanticEqual,
      classifyCorpusMatch: classifyCorpusMatch,
      hardwareCanonicalEqual: hardwareCanonicalEqual,
    };
  }

  return { attachLevels: attachLevels };
});
