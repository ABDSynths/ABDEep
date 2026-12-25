/**
 * LiveSysExInspector & AboutDialog — Glue de componentes compartidos (@abdsynths/shared) para ABDEep.
 * Facade over live_sysex_inspector_core.js (B9d).
 */

import {
  getLiveSysExInspector,
  openLiveSysExInspector,
  closeLiveSysExInspector,
  toggleLiveSysExInspector,
  updateLiveSysExInspector,
  AboutDialog,
  createAboutDialog,
  getAboutDialog,
  openAboutDialog,
  toHexByte,
  decodeSysExHeader,
  LiveSysExInspector,
  createLiveSysExInspector,
  packDeepMind8to7,
  unpackDeepMind7to8,
  getCurrentDeepMindSysExBuffer,
  importDeepMindSysExBuffer,
  importSysexBase64
} from './live_sysex_inspector_core.js';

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
    openAboutDialog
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

// Re-exportar para consumo de tests y otros módulos
export {
  getLiveSysExInspector,
  openLiveSysExInspector,
  closeLiveSysExInspector,
  toggleLiveSysExInspector,
  updateLiveSysExInspector,
  AboutDialog,
  createAboutDialog,
  getAboutDialog,
  openAboutDialog,
  toHexByte,
  decodeSysExHeader,
  LiveSysExInspector,
  createLiveSysExInspector,
  packDeepMind8to7,
  unpackDeepMind7to8,
  getCurrentDeepMindSysExBuffer,
  importDeepMindSysExBuffer,
  importSysexBase64
};
