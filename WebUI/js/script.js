/**
 * @purpose Orchestrates initialization of all script sub-modules and handles MIDI Learn, keyboard shortcuts, debug modals.
 * @purpose_en Facade: DOMContentLoaded init coordinator, MIDI Learn, shortcuts, debug/calibration modals.
 * Facade over script_init.js (B9d).
 */

import { initScriptControls } from './script_init.js';

document.addEventListener('DOMContentLoaded', function () {
    initScriptControls();
});
