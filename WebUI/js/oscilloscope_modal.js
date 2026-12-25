/**
 * ABD Eep — oscilloscope_modal.js (fachada)
 * Re-exporta todo el API público de oscilloscope_* y mantiene las globals de
 * window que usan el resto de scripts clásicos y los tests.
 * Extraído de oscilloscope_modal.js (B9c).
 */

import {
  OscilloscopeModal,
} from './oscilloscope_controller.js';
import {
  DEEPMIND_SCOPE_TAPS,
  drawDeepMindFilterOverlay,
} from './oscilloscope_renderer.js';

let _instance = null;

export function getOscilloscopeModal() {
  if (!_instance) {
    _instance = new OscilloscopeModal();
  }
  return _instance;
}

export function openOscilloscopeModal(mode, layout) {
  getOscilloscopeModal().open(mode, layout);
}

export function closeOscilloscopeModal() {
  if (_instance) {_instance.close();}
}

export function toggleOscilloscopeModal(mode, layout) {
  getOscilloscopeModal().toggle(mode, layout);
}

// ---- Globals de window (mantenidos para scripts clásicos y tests) ----
if (typeof window !== 'undefined') {
  Object.assign(window, {
    OscilloscopeModal,
    getOscilloscopeModal,
    openOscilloscopeModal,
    closeOscilloscopeModal,
    toggleOscilloscopeModal,
    drawDeepMindFilterOverlay,
  });

  // Atajos de teclado (Ctrl+O)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 'O')) {
      e.preventDefault();
      toggleOscilloscopeModal();
    }
  });

  // Delegación de clic para el botón OSC en el Programmer
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest('#programmer-osc-open-btn')) {
      e.preventDefault();
      toggleOscilloscopeModal();
    }
  });
}

// Re-exportar para consumo de tests y otros módulos
export {
  OscilloscopeModal,
  DEEPMIND_SCOPE_TAPS,
  drawDeepMindFilterOverlay,
};
