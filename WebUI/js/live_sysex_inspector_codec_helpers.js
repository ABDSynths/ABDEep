/**
 * Helpers de empaquetado 8-a-7 / 7-a-8 bits y reconstrucción desde caché del bridge
 * para LiveSysExInspector.
 */

/**
 * Empaquetado canónico 8-a-7 bits de DeepMind 12 (242 bytes -> 278 bytes).
 * @param {Uint8Array|Array<number>} unpackedBytes
 * @returns {Uint8Array}
 */
export function packDeepMind8to7(unpackedBytes) {
  if (typeof window !== 'undefined' && typeof window.pack8to7 === 'function') {
    try {
      return window.pack8to7(unpackedBytes);
    } catch (_) { /* fallback below */ }
  }
  const packed = new Uint8Array(278);
  let readIdx = 0;
  let writeIdx = 0;
  while (readIdx < 242 && writeIdx < 278) {
    let msbFlags = 0;
    const startWriteIdx = writeIdx;
    writeIdx++;
    for (let k = 1; k < 8; k++) {
      if (readIdx >= 242) {break;}
      let val = unpackedBytes[readIdx++] & 0xff;
      if (val & 0x80) {
        msbFlags |= (1 << (k - 1));
        val &= 0x7f;
      }
      packed[startWriteIdx + k] = val;
      writeIdx++;
    }
    packed[startWriteIdx] = msbFlags;
  }
  return packed;
}

/**
 * Desempaquetado canónico 7-a-8 bits de DeepMind 12 (278 bytes -> 242 bytes).
 * @param {Uint8Array|Array<number>} packedBytes
 * @returns {Uint8Array}
 */
export function unpackDeepMind7to8(packedBytes) {
  if (typeof window !== 'undefined' && typeof window.unpack7to8 === 'function') {
    try {
      return window.unpack7to8(packedBytes);
    } catch (_) { /* fallback below */ }
  }
  const unpacked = new Uint8Array(242);
  let writeIdx = 0;
  for (let i = 0; i < packedBytes.length; i += 8) {
    const msbFlags = packedBytes[i];
    for (let k = 1; k < 8; k++) {
      if (i + k >= packedBytes.length || writeIdx >= 242) {break;}
      let val = packedBytes[i + k] & 0x7f;
      if (msbFlags & (1 << (k - 1))) {
        val |= 0x80;
      }
      unpacked[writeIdx++] = val;
    }
  }
  return unpacked;
}

/**
 * Reconstruye los 242 bytes desempaquetados desde el cache de parámetros del bridge.
 * @returns {Uint8Array|null}
 */
export function buildUnpackedFromBridgeCache() {
  if (typeof window === 'undefined') {return null;}
  const bridge = typeof window.getBridge === 'function' ? window.getBridge() : window._bridgeInstance;
  if (!bridge || !bridge.parameterCache || !bridge.paramToByteOffset || typeof bridge._normalizedToRaw !== 'function') {
    return null;
  }
  const keys = Object.keys(bridge.parameterCache);
  if (keys.length === 0) {return null;}
  const out = new Uint8Array(242);
  for (let i = 0; i < keys.length; i++) {
    const paramId = keys[i];
    const offset = bridge.paramToByteOffset[paramId];
    if (typeof offset === 'number' && offset >= 0 && offset < 242) {
      out[offset] = bridge._normalizedToRaw(offset, bridge.parameterCache[paramId]) & 0xff;
    }
  }
  return out;
}
