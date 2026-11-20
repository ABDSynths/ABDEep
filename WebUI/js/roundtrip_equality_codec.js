/**
 * Protocol constants, 7/8-bit codec, input helpers, and Level 1 (rawCodecEqual)
 * for RoundTripEquality.
 */
(function (root, factory) {
  const mod = factory();
  if (typeof module === 'object' && module.exports) { module.exports = mod; }
  else if (typeof window !== 'undefined') { window._RTECodec = mod; }
  if (typeof globalThis !== 'undefined') { globalThis._RTECodec = mod; }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const CONSTS = {
    UNPACKED_LEN: 242,
    SYSEX_MSG_LEN: 291,
    SYSEX_HEADER_LEN: 10,
    SYSEX_PACKED_LEN: 278,
    SYSEX_TAIL_LEN: 3,
    NAME_START: 223,
    NAME_END: 238,
    TAIL_START: 239,
    TAIL_END: 241,
    FUZZ_MAX_PAYLOAD: 500,
    FUZZ_MAX_TIMEOUT_MS: 100,
    EXACT: 'exact_match',
    CANONICAL: 'canonical_match',
    SEMANTIC: 'semantic_match',
    KNOWN_EXCEPTION: 'known_exception',
    NO_MATCH: 'no_match',
  };

  function attachCodec(api) {
    function unpack7to8(packedBytes) {
      const unpacked = new Uint8Array(CONSTS.UNPACKED_LEN);
      let writeIdx = 0;
      for (let i = 0; i < packedBytes.length; i += 8) {
        const msbFlags = packedBytes[i];
        for (let k = 1; k < 8; k++) {
          if (i + k >= packedBytes.length) { break; }
          if (writeIdx >= CONSTS.UNPACKED_LEN) { break; }
          let val = packedBytes[i + k];
          if (msbFlags & (1 << (k - 1))) { val |= 0x80; }
          unpacked[writeIdx++] = val;
        }
      }
      return unpacked;
    }

    function pack8to7(unpackedBytes) {
      const packed = new Uint8Array(CONSTS.SYSEX_PACKED_LEN);
      let readIdx = 0;
      let writeIdx = 0;
      while (readIdx < CONSTS.UNPACKED_LEN && writeIdx < CONSTS.SYSEX_PACKED_LEN) {
        let msbFlags = 0;
        const startWriteIdx = writeIdx;
        writeIdx++;
        for (let k = 1; k < 8; k++) {
          if (readIdx >= CONSTS.UNPACKED_LEN) { break; }
          let val = unpackedBytes[readIdx++];
          if (val & 0x80) {
            msbFlags |= (1 << (k - 1));
            val &= 0x7F;
          }
          packed[startWriteIdx + k] = val;
          writeIdx++;
        }
        packed[startWriteIdx] = msbFlags;
      }
      return packed;
    }

    function toBytes(input) {
      if (input instanceof Uint8Array) { return input; }
      if (input && input.buffer instanceof ArrayBuffer && typeof input.length === 'number') {
        return new Uint8Array(input.buffer, input.byteOffset || 0, input.length);
      }
      return new Uint8Array(input);
    }

    function isCanonicalSysexHeader(msg) {
      return msg.length === CONSTS.SYSEX_MSG_LEN &&
        msg[0] === 0xF0 && msg[1] === 0x00 && msg[2] === 0x20 && msg[3] === 0x32 &&
        msg[4] === 0x20 && msg[6] === 0x02 && msg[290] === 0xF7;
    }

    function toUnpacked(input, opts) {
      const bytes = toBytes(input);
      if (bytes.length === CONSTS.UNPACKED_LEN) { return { unpacked: bytes, kind: 'unpacked' }; }
      if (bytes.length === CONSTS.SYSEX_PACKED_LEN) {
        return { unpacked: api.unpack7to8(bytes), kind: 'packed' };
      }
      if (bytes.length === CONSTS.SYSEX_MSG_LEN) {
        const headerOk = isCanonicalSysexHeader(bytes);
        if (!headerOk && opts && opts.requireHeader) {
          return { error: 'invalid_sysex_header' };
        }
        const payload = bytes.slice(CONSTS.SYSEX_HEADER_LEN, CONSTS.SYSEX_HEADER_LEN + CONSTS.SYSEX_PACKED_LEN);
        const bankNum = bytes[8] & 0x07;
        return {
          unpacked: api.unpack7to8(payload),
          packed: payload,
          kind: 'sysex',
          headerOk: headerOk,
          header: { bank: bankNum, bankLetter: String.fromCharCode(65 + bankNum), prog: bytes[9] & 0x7F },
        };
      }
      return { error: 'invalid_length' };
    }

    function bytesEqual(a, b) {
      if (a.length !== b.length) { return false; }
      for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) { return false; }
      }
      return true;
    }

    function diffOffsets(a, b) {
      const diffs = [];
      const n = Math.min(a.length, b.length);
      for (let i = 0; i < n; i++) {
        if (a[i] !== b[i]) { diffs.push(i); }
      }
      return diffs;
    }

    function resolveRegistry(opts) {
      if (opts && opts.registry) { return opts.registry; }
      if (typeof window !== 'undefined' && window.ParameterRegistry) { return window.ParameterRegistry; }
      if (typeof globalThis !== 'undefined' && globalThis.ParameterRegistry) { return globalThis.ParameterRegistry; }
      return null;
    }

    function isReservedByte(i) {
      return i >= CONSTS.NAME_START && i <= CONSTS.TAIL_END;
    }

    function rawCodecEqual(aInput, bInput, opts) {
      const result = {
        level: 1,
        classification: 'mismatch',
        equal: false,
        roundTripExact: { a: false, b: false },
        mismatches: [],
        kind: 'unpacked',
      };
      const a = toUnpacked(aInput, opts);
      if (a.error) { result.error = 'a:' + a.error; return result; }
      const b = toUnpacked(bInput, opts);
      if (b.error) { result.error = 'b:' + b.error; return result; }
      if (a.kind !== b.kind) { result.kind = a.kind + '/' + b.kind; }

      result.roundTripExact.a = bytesEqual(a.unpacked, api.unpack7to8(api.pack8to7(a.unpacked)));
      result.roundTripExact.b = bytesEqual(b.unpacked, api.unpack7to8(api.pack8to7(b.unpacked)));
      result.mismatches = diffOffsets(a.unpacked, b.unpacked);
      result.equal = result.roundTripExact.a && result.roundTripExact.b && result.mismatches.length === 0;
      result.classification = result.equal ? 'exact' : 'mismatch';
      return result;
    }

    return {
      unpack7to8: unpack7to8,
      pack8to7: pack8to7,
      toBytes: toBytes,
      toUnpacked: toUnpacked,
      bytesEqual: bytesEqual,
      resolveRegistry: resolveRegistry,
      isReservedByte: isReservedByte,
      rawCodecEqual: rawCodecEqual,
    };
  }

  return { CONSTS: CONSTS, attachCodec: attachCodec };
});
