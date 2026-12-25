/**
 * @purpose Modal controls for the FX editor: open/close, slot selection, type selectors, routing, pages, mode buttons.
 * @purpose_en FX modal interactive controls for managing all 4 FX slots and global routing/mode.
 * Facade over effects_controls_modal.js and effects_controls_fx.js (B9d).
 */

import { initEffectsModal } from './effects_controls_modal.js';
import { initEffectsFX } from './effects_controls_fx.js';

// eslint-disable-next-line no-unused-vars -- called from initEffectsControls
export function initEffectsControls() {
    initEffectsModal();
    initEffectsFX();
}

if (typeof window !== 'undefined') {
    window.initEffectsControls = initEffectsControls;
}
