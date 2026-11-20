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

export function getLiveSysExInspector() {
  if (!_instance) {
    const initialBuf = getCurrentDeepMindSysExBuffer();
    _instance = createLiveSysExInspector({
      title: 'DeepMind Live SysEx Inspector',
      floating: true,
      bytesPerRow: 16,
      initialBuffer: initialBuf,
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

export function toggleLiveSysExInspector() {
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
  const initInspectorListeners = () => {
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        toggleLiveSysExInspector();
      }
    });

    document.addEventListener('click', (e) => {
      if (e.target && typeof e.target.closest === 'function' && e.target.closest('#menu-sysex-inspector')) {
        e.preventDefault();
        toggleLiveSysExInspector();
      }
    });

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
    document.addEventListener('DOMContentLoaded', initInspectorListeners, { once: true });
  } else {
    initInspectorListeners();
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
  AboutDialog,
  createAboutDialog,
  getAboutDialog,
  openAboutDialog,
};
