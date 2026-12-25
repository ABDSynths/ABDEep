/**
 * ABD Eep — fx_faceplate_bridge.js
 * Clase DeepMindFxSlotBridge: combina ciclo de vida (base) y E/S de parámetros (IO).
 * Extraído de fx_faceplate_modal.js (B9c).
 */

import { DeepMindFxSlotBridgeIO } from './fx_faceplate_bridge_io.js';
import { DEEPMIND_TO_ALGO, DEEPMIND_FX_PARAM_MAP } from './fx_faceplate_constants.js';

class DeepMindFxSlotBridge extends DeepMindFxSlotBridgeIO {
  constructor(...args) {
    super(...args);
  }
}

export { DeepMindFxSlotBridge };
export { DEEPMIND_TO_ALGO, DEEPMIND_FX_PARAM_MAP };
