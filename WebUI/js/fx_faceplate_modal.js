/**
 * ABD Eep — fx_faceplate_modal.js (fachada)
 * Re-exporta todo el API público de fx_faceplate_* y mantiene las globals de
 * window que usan el resto de scripts clásicos y los tests.
 * Extraído de fx_faceplate_modal.js (B9c).
 */

import {
  DEEPMIND_TO_ALGO,
  DEEPMIND_FX_PARAM_MAP,
  DeepMindFxSlotBridge,
} from './fx_faceplate_events.js';

import {
  readSlotFxTypeId,
  openFxFaceplateModal,
  updateFxRoutingDiagram,
  bindAbdeepFxArtCoverPopups,
} from './fx_faceplate_layout.js';

import {
  DEEPMIND_SPACE_ECHO_NAMES,
  getPresets,
  getPresetIndex,
  getPresetName,
  loadPreset,
  loadFactoryPreset,
} from './fx_faceplate_render.js';

import { FxFaceplateModal, openFxPicker } from '@abdsynths/shared/components';

// ---- Globals de window (mantenidos para scripts clásicos y tests) ----
if (typeof window !== 'undefined') {
  window.DEEPMIND_TO_ALGO = DEEPMIND_TO_ALGO;
  window.DEEPMIND_FX_PARAM_MAP = DEEPMIND_FX_PARAM_MAP;
  window.DeepMindFxSlotBridge = DeepMindFxSlotBridge;
  window.FxFaceplateModal = FxFaceplateModal;
  window.openFxFaceplateModal = openFxFaceplateModal;
  window.openFxPicker = openFxPicker;
  window.bindAbdeepFxArtCoverPopups = bindAbdeepFxArtCoverPopups;
  window._faceplateModalInstance = null;
  window.updateFxRoutingDiagram = updateFxRoutingDiagram;

  if (typeof document !== 'undefined') {
    const initFxViews = () => {
      updateFxRoutingDiagram();
      bindAbdeepFxArtCoverPopups();
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initFxViews);
    } else {
      initFxViews();
    }
  }
}

// Re-exportaciones para consumo de otros módulos
export {
  DEEPMIND_TO_ALGO,
  DEEPMIND_FX_PARAM_MAP,
  DeepMindFxSlotBridge,
  readSlotFxTypeId,
  openFxFaceplateModal,
  updateFxRoutingDiagram,
  bindAbdeepFxArtCoverPopups,
  DEEPMIND_SPACE_ECHO_NAMES,
  getPresets,
  getPresetIndex,
  getPresetName,
  loadPreset,
  loadFactoryPreset,
  FxFaceplateModal,
};
