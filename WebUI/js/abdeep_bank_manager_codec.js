/**
 * ABDEep -- js/abdeep_bank_manager_codec.js
 * Codec & slot mapping (8 banks A..H x 128 = 1024) between ABDEep host memory and ABDBankManager.
 * Strictly < 120 lines. ESLint clean. Zero emojis.
 */

export const BANK_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const SLOTS_PER_BANK = 128;
export const TOTAL_SLOTS = BANK_LETTERS.length * SLOTS_PER_BANK;
export const ABYSSMIND_PRO_FORMAT = 'abyssmind-pro-v1';

export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || 0);
  let bin = '';
  for (let i = 0; i < arr.length; i++) {
    bin += String.fromCharCode(arr[i]);
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const bin = atob(String(b64 || ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export function resolveGlobalSlot(slot) {
  const safe = Math.max(0, Math.min(TOTAL_SLOTS - 1, Math.floor(Number(slot) || 0)));
  const bankIdx = Math.floor(safe / SLOTS_PER_BANK);
  const patchIndex = safe % SLOTS_PER_BANK;
  const bankLetter = BANK_LETTERS[bankIdx] || 'A';
  return { bankIdx, bankLetter, patchIndex, factoryBankName: `Factory Bank ${bankLetter}` };
}

export function normalize242(raw) {
  const out = new Uint8Array(242);
  if (!raw) { return out; }
  const len = Math.min(242, raw.length || 0);
  for (let i = 0; i < len; i++) {
    out[i] = Number(raw[i]) & 0xFF;
  }
  return out;
}

export function decodeSysExPatchName(bytes) {
  if (!bytes || bytes.length < 239) { return ''; }
  let text = '';
  for (let i = 223; i < 239; i++) {
    const ch = bytes[i];
    if (ch === 0) { break; }
    if (ch >= 32 && ch < 127) { text += String.fromCharCode(ch); }
  }
  return text.trim();
}

export function readSlotPatch(env, slot) {
  const { bankLetter, patchIndex, factoryBankName } = resolveGlobalSlot(slot);
  const hwBank = env?.hardwareBanks?.[bankLetter];
  const facBank = env?.loadedBanks?.[factoryBankName];
  return (Array.isArray(hwBank) && hwBank[patchIndex])
    || (Array.isArray(facBank) && facBank[patchIndex])
    || null;
}

export function encodeHostPatchPayload(patch, system, fallbackParams = {}) {
  const unpackedBytes = normalize242(patch?.unpackedBytes);
  const sys = system === 'sysex' ? 'sysex' : 'native';
  if (sys === 'sysex') {
    return bytesToBase64(unpackedBytes);
  }
  const params = patch?.params || patch?.parameterState || fallbackParams || {};
  const envelope = {
    format: ABYSSMIND_PRO_FORMAT,
    name: patch?.name || decodeSysExPatchName(unpackedBytes) || 'Init Patch',
    unpackedBytes: Array.from(unpackedBytes),
    params: { ...params },
    meta: patch?.meta && typeof patch.meta === 'object' ? patch.meta : {},
  };
  return bytesToBase64(new TextEncoder().encode(JSON.stringify(envelope)));
}

export function decodeHostPatchPayload(base64Payload, _system, fallbackName = 'Init Patch') {
  const raw = base64ToBytes(base64Payload);
  if (raw.length > 2 && raw[0] === 0x7B) {
    try {
      const obj = JSON.parse(new TextDecoder().decode(raw));
      if (obj && typeof obj === 'object') {
        const unpackedBytes = normalize242(obj.unpackedBytes);
        const name = (typeof obj.name === 'string' && obj.name.trim())
          ? obj.name.trim()
          : (decodeSysExPatchName(unpackedBytes) || fallbackName);
        const rawParams = obj.params || obj.parameterState || {};
        const params = {};
        if (rawParams && typeof rawParams === 'object') {
          for (const [k, v] of Object.entries(rawParams)) {
            if (typeof v === 'number' && Number.isFinite(v)) { params[k] = v; }
          }
        }
        const meta = obj.meta && typeof obj.meta === 'object' ? obj.meta : {};
        return { name, unpackedBytes, params, meta };
      }
    } catch { /* fallback to binary SysEx payload */ }
  }
  const unpackedBytes = normalize242(raw);
  const name = decodeSysExPatchName(unpackedBytes) || fallbackName;
  return { name, unpackedBytes, params: {}, meta: {} };
}

export function applyExtendedProParams(env, params) {
  if (!params || typeof params !== 'object') { return; }
  const b = typeof env?.getBridge === 'function' ? env.getBridge() : null;
  for (const [paramId, val] of Object.entries(params)) {
    if (typeof val !== 'number' || !Number.isFinite(val)) { continue; }
    const norm = Math.max(0, Math.min(1, val));
    if (b?.parameterCache) { b.parameterCache[paramId] = norm; }
    if (env?.wasmBridge && typeof env.wasmBridge.setParameter === 'function') {
      env.wasmBridge.setParameter(paramId, norm);
    }
    if (b?.isJuce && typeof b.setParameter === 'function') {
      try { b.setParameter(paramId, norm, true); } catch { /* ignore */ }
    }
  }
}
