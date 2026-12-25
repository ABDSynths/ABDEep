/**
 * @purpose Global state for patch/bank rendering.
 * Extracted from browser_render.js (B9d).
 */

// ── Global State ──
const loadedBanks = {};
window.loadedBanks = loadedBanks;
const _initActiveBank = 'Factory Bank A';
window.currentActiveBank = _initActiveBank;
const _initActivePatchIdx = 0;
window.currentActivePatchIndex = _initActivePatchIdx;

// Note: currentActiveBank and currentActivePatchIndex are modified via window.*
// by initBankManager() in browser.js. Always read from window.currentActiveBank
// and window.currentActivePatchIndex instead of local aliases.

const hardwareBanks = {
    A: window.createEmptyBank(),
    B: window.createEmptyBank(),
    C: window.createEmptyBank(),
    D: window.createEmptyBank(),
    E: window.createEmptyBank(),
    F: window.createEmptyBank(),
    G: window.createEmptyBank(),
    H: window.createEmptyBank(),
};
window.hardwareBanks = hardwareBanks;

window.currentHwBankLetter = 'A';
window.currentHwPatchIndex = -1;

// Note: currentHwBankLetter and currentHwPatchIndex are modified via window.*
// by initBankManager() in browser.js. Always read from window.currentHwBankLetter
// and window.currentHwPatchIndex instead of local aliases.

const FACTORY_BANKS_LIST = [
    'Factory Bank A', 'Factory Bank B', 'Factory Bank C', 'Factory Bank D',
    'Factory Bank E', 'Factory Bank F', 'Factory Bank G', 'Factory Bank H',
];
window.FACTORY_BANKS_LIST = FACTORY_BANKS_LIST;

export { loadedBanks, hardwareBanks, FACTORY_BANKS_LIST };
