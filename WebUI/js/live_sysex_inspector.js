/**
 * LiveSysExInspector & AboutDialog — Glue de componentes compartidos (@abdsynths/shared) para ABDEep.
 */

import {
  LiveSysExInspector,
  createLiveSysExInspector,
  toHexByte,
  decodeSysExHeader,
} from '@abdsynths/shared/components';
import {
  packDeepMind8to7,
  unpackDeepMind7to8,
  getCurrentDeepMindSysExBuffer,
  importDeepMindSysExBuffer,
  importSysexBase64,
  setOnImportSysExCallback,
} from './live_sysex_inspector_codec.js';
import {
  AboutDialog,
  createAboutDialog,
  getAboutDialog,
  openAboutDialog,
} from './live_sysex_inspector_about.js';

let _instance = null;
let _isVisible = false;

/**
 * Resuelve la descripción semántica de un byte de la trama SysEx para el inspector.
 * En una trama de 291 bytes de DeepMind, los bytes 0-9 son cabecera, 10-287 son datos
 * empaquetados en 7 bits, 288-289 son checksum/fin y 290 es F7.
 * @param {number} offset
 * @param {number} val
 * @param {Uint8Array} buffer
 * @returns {string|object|null}
 */
export function describeDeepMindByte(offset, val, buffer) {
  if (offset === 0) return { name: 'SOF (Start of Exclusive)', group: 'MIDI', detail: '0xF0' };
  if (offset === 1) return { name: 'Manufacturer ID (Behringer)', group: 'Header', detail: '0x00' };
  if (offset === 2) return { name: 'Manufacturer ID part 2', group: 'Header', detail: '0x20' };
  if (offset === 3) return { name: 'Manufacturer ID part 3', group: 'Header', detail: '0x32' };
  if (offset === 4) return { name: 'Model ID (DeepMind 12)', group: 'Header', detail: '0x20' };
  if (offset === 5) return { name: 'Device ID', group: 'Header', detail: '0x7F (All / Broadcast)' };
  if (offset === 6) return { name: 'Command / Packet Type', group: 'Header', detail: '0x02 (Program Dump)' };
  if (offset === 7) return { name: 'Sub-command', group: 'Header', detail: '0x07' };
  if (offset === 8) return { name: 'Bank Index', group: 'Header', detail: `Bank ${val + 1}` };
  if (offset === 9) return { name: 'Program Index', group: 'Header', detail: `Program ${val + 1}` };
  if (offset === 290) return { name: 'EOX (End of Exclusive)', group: 'MIDI', detail: '0xF7' };

  // Si el buffer es de 242 bytes (desempaquetado raw)
  if (buffer.length === 242) {
    const rawOffset = offset;
    const bm = (typeof window !== 'undefined' && window.BYTE_MAP) ? window.BYTE_MAP[rawOffset] : null;
    const paramName = bm && bm.param ? bm.param : `Byte ${rawOffset}`;
    const region = bm && bm.region ? bm.region : 'Parameter';
    let detail = `Valor raw: ${val} (0x${toHexByte(val)})`;

    if (typeof window !== 'undefined' && typeof window.formatParamValue === 'function' && bm && bm.param) {
      const norm = val / 255;
      const formatted = window.formatParamValue(bm.param, norm);
      if (formatted && formatted !== '—') {
        detail += ` · ${formatted}`;
      }
    }
    return { name: paramName, group: region, detail };
  }

  // Si el buffer es de 291 bytes (trama SysEx completa)
  if (buffer.length === 291 && offset >= 10 && offset < 288) {
    const payloadOffset = offset - 10;
    const groupIdx = Math.floor(payloadOffset / 8);
    const subIdx = payloadOffset % 8;

    if (subIdx === 0) {
      return {
        name: `MSB Mask Group ${groupIdx + 1}`,
        group: '7-Bit Packing',
        detail: `Flags MSB para los siguientes 7 bytes (bits 7)`
      };
    }

    const unpackedIdx = (groupIdx * 7) + (subIdx - 1);
    if (unpackedIdx < 242) {
      const bm = (typeof window !== 'undefined' && window.BYTE_MAP) ? window.BYTE_MAP[unpackedIdx] : null;
      const paramName = bm && bm.param ? bm.param : `Param #${unpackedIdx}`;
      const region = bm && bm.region ? bm.region : 'Parameter';
      let detail = `Mapea a EditBuffer[${unpackedIdx}]`;
      if (typeof window !== 'undefined' && typeof window.formatParamValue === 'function' && bm && bm.param) {
        const norm = val / 127;
        const formatted = window.formatParamValue(bm.param, norm);
        if (formatted && formatted !== '—') {
          detail += ` · aprox ${formatted}`;
        }
      }
      return { name: paramName, group: region, detail };
    }
  }

  return { name: `Offset ${offset}`, group: 'Payload', detail: `0x${toHexByte(val)}` };
}

function getLiveSysExInspector() {
  if (!_instance || _instance.isDestroyed) {
    const initialBuf = getCurrentDeepMindSysExBuffer();
    _instance = createLiveSysExInspector({
      title: 'DeepMind Live SysEx Inspector',
      floating: true,
      bytesPerRow: 16,
      initialBuffer: initialBuf,
      describeByte: describeDeepMindByte,
      onClose: () => {
        _isVisible = false;
      },
      onOpen: () => {
        _isVisible = true;
      },
    });
    _instance.hide();
  }
  return _instance;
}

function openLiveSysExInspector() {
  const inspector = getLiveSysExInspector();
  inspector.show();
  _isVisible = true;
  updateLiveSysExInspector();
}

function closeLiveSysExInspector() {
  if (_instance) {
    _instance.hide();
    _isVisible = false;
  }
}

function toggleLiveSysExInspector() {
  const inspector = getLiveSysExInspector();
  inspector.toggle();
  _isVisible = inspector.isOpen();
  if (_isVisible) {
    updateLiveSysExInspector();
  }
}

export function updateLiveSysExInspector(rawBytes) {
  if (!_instance || !_instance.isOpen()) {return;}
  const buf = getCurrentDeepMindSysExBuffer(rawBytes);
  _instance.updateBuffer(buf);
}

setOnImportSysExCallback(updateLiveSysExInspector);

// Exposición en window para compatibilidad con scripts clásicos de ABDEep
if (typeof window !== 'undefined') {
  Object.assign(window, {
    toHexByte,
    decodeSysExHeader,
    LiveSysExInspector,
    createLiveSysExInspector,
    packDeepMind8to7,
    unpackDeepMind7to8,
    getCurrentDeepMindSysExBuffer,
    importDeepMindSysExBuffer,
    importSysexBase64,
    getLiveSysExInspector,
    openLiveSysExInspector,
    closeLiveSysExInspector,
    toggleLiveSysExInspector,
    updateLiveSysExInspector,
    AboutDialog,
    createAboutDialog,
    getAboutDialog,
    openAboutDialog,
  });
}

// Inicialización de escuchadores globales en navegador
if (typeof document !== 'undefined') {
  // Atajo global Ctrl+I / Cmd+I
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'i' || e.key === 'I')) {
      e.preventDefault();
      toggleLiveSysExInspector();
    }
  });

  // Delegación de clic para el botón SYSEX en el Programmer
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest('#programmer-sysex-open-btn')) {
      e.preventDefault();
      toggleLiveSysExInspector();
    }
  });

  // Clic directo en el visor LCD hex log secundario para abrir el inspector (si estuviera presente)
  const bindLegacyHexLog = () => {
    const sysexLog = document.getElementById('sysex-hex-log');
    if (sysexLog) {
      sysexLog.style.cursor = 'pointer';
      sysexLog.title = 'Click to open Live SysEx Inspector (Ctrl+I)';
      sysexLog.addEventListener('click', (e) => {
        if (!e.shiftKey && !e.ctrlKey) {
          toggleLiveSysExInspector();
        }
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindLegacyHexLog, { once: true });
  } else {
    bindLegacyHexLog();
  }
}

export {
  toHexByte,
  decodeSysExHeader,
  LiveSysExInspector,
  createLiveSysExInspector,
  packDeepMind8to7,
  unpackDeepMind7to8,
  getCurrentDeepMindSysExBuffer,
  importDeepMindSysExBuffer,
  importSysexBase64,
  getLiveSysExInspector,
  openLiveSysExInspector,
  closeLiveSysExInspector,
  toggleLiveSysExInspector,
  AboutDialog,
  createAboutDialog,
  getAboutDialog,
  openAboutDialog,
};
