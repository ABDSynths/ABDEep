/**
 * Codificación/decodificación y construcción/inyección SysEx 8-a-7 / 7-a-8 para LiveSysExInspector.
 */

import {
  packDeepMind8to7,
  unpackDeepMind7to8,
  buildUnpackedFromBridgeCache,
} from './live_sysex_inspector_codec_helpers.js';

export { packDeepMind8to7, unpackDeepMind7to8 };

let _onImportCallback = null;

export function setOnImportSysExCallback(fn) {
  _onImportCallback = typeof fn === 'function' ? fn : null;
}

/**
 * Genera el mensaje SysEx completo de 291 bytes de DeepMind 12 a partir del Edit Buffer en vivo.
 * @param {Uint8Array|Array<number>} [overrideBytes]
 * @returns {Uint8Array}
 */
export function getCurrentDeepMindSysExBuffer(overrideBytes) {
  if (overrideBytes && overrideBytes.length === 291 && overrideBytes[0] === 0xf0 && overrideBytes[290] === 0xf7) {
    return new Uint8Array(overrideBytes);
  }

  let bytes = overrideBytes || (typeof window !== 'undefined' ? (window._liveUnpackedBytes || window._lastUnpackedBytes) : null);
  if (!bytes || bytes.length < 242) {
    if (typeof window !== 'undefined' && window.loadedBanks && window.currentActiveBank) {
      const bank = window.loadedBanks[window.currentActiveBank];
      const patch = bank && bank[window.currentActivePatchIndex];
      if (patch && patch.unpackedBytes) {
        bytes = patch.unpackedBytes;
      }
    }
  }
  if (!bytes || bytes.length < 242) {
    bytes = buildUnpackedFromBridgeCache();
  }

  const syxMsg = new Uint8Array(291);
  syxMsg[0] = 0xf0;
  syxMsg[1] = 0x00;
  syxMsg[2] = 0x20;
  syxMsg[3] = 0x32;
  syxMsg[4] = 0x20;
  syxMsg[5] = 0x7f;
  syxMsg[6] = 0x02;
  syxMsg[7] = 0x07;
  syxMsg[8] = 0x00;
  syxMsg[9] = (typeof window !== 'undefined' && typeof window.currentActivePatchIndex === 'number')
    ? (window.currentActivePatchIndex & 0x7f)
    : 0x00;

  if (bytes && bytes.length >= 242) {
    try {
      const packed = packDeepMind8to7(bytes);
      syxMsg.set(packed.subarray(0, 278), 10);
    } catch (_) { /* ignore */ }
  }

  syxMsg[290] = 0xf7;
  return syxMsg;
}

/**
 * Inyecta una trama SysEx de 291 bytes (o 242 bytes desempaquetados, o hex) de vuelta al motor.
 * @param {Uint8Array|Array<number>|string} input
 * @returns {Uint8Array|null}
 */
export function importDeepMindSysExBuffer(input) {
  let raw = null;
  if (typeof input === 'string') {
    const clean = input.trim();
    const hexTokens = clean.replace(/0x/gi, '').match(/[0-9a-fA-F]{2}/g);
    if (hexTokens && hexTokens.length >= 242) {
      raw = new Uint8Array(hexTokens.map((h) => parseInt(h, 16)));
    }
  } else if (input instanceof Uint8Array || Array.isArray(input)) {
    raw = new Uint8Array(input);
  }
  if (!raw) {return null;}

  let unpacked = null;
  if (raw.length >= 291 && raw[0] === 0xf0 && raw[1] === 0x00 && raw[2] === 0x20 && raw[3] === 0x32) {
    unpacked = unpackDeepMind7to8(raw.slice(10, 288));
  } else if (raw.length === 242) {
    unpacked = new Uint8Array(raw);
  } else {
    return null;
  }

  let patchName = 'Imported SysEx';
  const nameChars = [];
  for (let i = 223; i <= 238 && i < unpacked.length; i++) {
    const c = unpacked[i];
    if (c >= 32 && c < 127) {
      nameChars.push(String.fromCharCode(c));
    } else if (c === 0) {
      break;
    }
  }
  if (nameChars.length > 0 && nameChars.join('').trim().length > 0) {
    patchName = nameChars.join('').trim();
  }

  if (typeof window !== 'undefined') {
    window._liveUnpackedBytes = new Uint8Array(unpacked);
    window._lastUnpackedBytes = new Uint8Array(unpacked);
    window._lastPresetName = patchName;
    if (typeof window.triggerMidiDump === 'function') {
      window.triggerMidiDump({ name: patchName, unpackedBytes: unpacked });
    }
  }

  if (_onImportCallback) {
    _onImportCallback(unpacked);
  }
  return unpacked;
}

/**
 * Importa una trama SysEx codificada en Base64 hacia el motor y el inspector.
 * @param {string} base64Str
 * @returns {Uint8Array|null}
 */
export function importSysexBase64(base64Str) {
  if (typeof base64Str !== 'string' || !base64Str.trim()) {return null;}
  try {
    const bin = typeof atob === 'function'
      ? atob(base64Str.trim())
      : Buffer.from(base64Str.trim(), 'base64').toString('binary');
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i) & 0xff;
    }
    return importDeepMindSysExBuffer(bytes);
  } catch (_) {
    return null;
  }
}
