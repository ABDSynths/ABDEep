/**
 * @purpose Built-in FX presets data and HTML escaping helper.
 * Facade over effects_presets_catalog.js (B9d). Pure data + pure utility function.
 */

import { DEFAULT_FX_PRESETS } from './effects_presets_catalog.js';

// Consolidación (prep Fase 6): el escaper canónico vive en dom_sanitize.js (cargado primero
// en index.html). Este módulo DELEGA en él; el fallback solo cubre la carga standalone
// (tests/Node) sin dom_sanitize.js. Comportamiento unificado: null/undefined → ''.
// NOTA IMPORTANTE: la función local se llama `escapeHtmlFx` (NO `escapeHtml`) porque
// en scripts clásicos una `function escapeHtml` top-level crea un binding global HOISTEADO
// que sobrescribe el canónico de dom_sanitize.js ANTES de capturar `_canonicalEscapeHtmlFx`,
// provocando recursión infinita (stack overflow).
const _canonicalEscapeHtmlFx = (typeof globalThis !== 'undefined' && typeof globalThis.escapeHtml === 'function')
    ? globalThis.escapeHtml
    : null;

function escapeHtmlFx(str) {
    if (_canonicalEscapeHtmlFx) {return _canonicalEscapeHtmlFx(str);}
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/\"/g, '&quot;').replace(/'/g, '&#039;');
}

// Export to globalThis for cross-file access
globalThis.DEFAULT_FX_PRESETS = DEFAULT_FX_PRESETS;
// Exponer escapeHtml SOLO si el canónico (dom_sanitize.js) aún no lo definió:
// en el navegador dom_sanitize carga primero y esta línea no lo clobberea.
if (typeof globalThis !== 'undefined' && typeof globalThis.escapeHtml !== 'function') {
    globalThis.escapeHtml = escapeHtmlFx;
}

const DM_NAME_TO_DSP_ID = {
    'ambience': 4, 'tcdeepverb': 22, 'deep verb': 22, 'deepverb': 22,
    'roomrev': 27, 'room': 27, 'vintageroom': 28, 'vintage': 28,
    'hallreverb': 1, 'hall': 1, 'chamberrev': 26, 'chamber': 26,
    'plate reverb': 2, 'plate': 2, 'rich plate': 3,
    'gated reverb': 5, 'gated': 5, 'reverse reverb': 6, 'reverse': 6,
    'chorusrev': 24, 'chorus verb': 24, 'delayrev': 25, 'delay verb': 25,
    'flangerrev': 23, 'flang verb': 23, 'midaseq': 30, 'midas eq': 30,
    'enhancer': 18, 'faircomp': 31, 'fair comp': 31,
    'mbdistortion': 32, 'multi-band dist': 32, 'multiband dist': 32,
    'rackamp': 7, 'rack amp': 7, 'edison': 19,
    'autopan/trem': 20, 'auto pan': 20, 'autopan': 20,
    'noisegate': 33, 'noise gate': 33, 'delay': 13,
    '3tap delay': 14, '3-tap delay': 14, '4tap delay': 15, '4-tap delay': 15,
    't-raydelay': 21, 't-ray delay': 21, 'decimatordelay': 34, 'decimator delay': 34,
    'moddlyrev': 12, 'mod delay verb': 12, 'stereo chorus': 10, 'chorus-d': 17,
    'stereo flanger': 11, 'stereo phaser': 9, 'mood filter': 8,
    'dual pitch': 29, 'vintage pitch': 35, 'rotary speaker': 16,
    'bbd chorus': 36, 'solina ensemble': 37, 'ring mod': 38, 'space echo': 39,
    'analog tape delay': 40, 'shimmer delay': 41, 'granular delay': 42,
    'pattern freeze': 43, 'ducking delay': 44, 'spectral delay': 45,
    'frequency shifter': 46, 'harmonic reso': 47, 'combulator': 48,
    'mb vocoder': 49, 'oversampled dist': 50, 'wave shaper': 51,
    'fdn reverb': 52, 'zita reverb': 53, 'nimbus': 54, 'bonsai': 55,
    'tree monster': 56, 'freeverb': 57, 'saturation': 58, 'schroeder': 59,
    'shelf filter': 60
};

const DM_ID_TO_DSP_ID = {
    0: 0, 1: 4, 2: 22, 3: 27, 4: 28, 5: 1, 6: 26, 7: 2, 8: 3, 9: 5, 10: 6,
    11: 24, 12: 25, 13: 23, 14: 30, 15: 18, 16: 31, 17: 32, 18: 7, 19: 19,
    20: 20, 21: 33, 22: 13, 23: 14, 24: 15, 25: 21, 26: 34, 27: 12, 28: 10,
    29: 17, 30: 11, 31: 9, 32: 8, 33: 29, 34: 35, 35: 16
};

function getFxPresetEffectId(preset) {
    if (!preset) { return 0; }
    if (typeof preset.effectId === 'number') { return preset.effectId; }
    if (typeof preset.typeId === 'number') { return preset.typeId; }

    if (typeof preset.name === 'string') {
        const lower = preset.name.toLowerCase().trim();
        for (const key of Object.keys(DM_NAME_TO_DSP_ID)) {
            if (lower.startsWith(key) || lower.startsWith(key + ' ') || lower.startsWith(key + '(')) {
                return DM_NAME_TO_DSP_ID[key];
            }
        }
    }

    const raw = preset.type;
    if (typeof raw !== 'number') { return 0; }

    if (raw > 1.0) {
        return Math.round(raw);
    }

    const id56 = Math.round(raw * 56.0);
    const err56 = Math.abs(raw * 56.0 - id56);

    const id35 = Math.round(raw * 35.0);
    const err35 = Math.abs(raw * 35.0 - id35);

    const id49 = Math.round(raw * 49.0);
    const err49 = Math.abs(raw * 49.0 - id49);

    if (err56 < 0.005 && id56 >= 0 && id56 <= 60) {
        return id56;
    }

    if (err35 < 0.005 && id35 >= 1 && id35 <= 35 && DM_ID_TO_DSP_ID[id35] !== undefined) {
        return DM_ID_TO_DSP_ID[id35];
    }

    if (err49 < 0.005 && id49 >= 0 && id49 <= 60) {
        return id49;
    }

    return Math.round(raw * 56.0);
}

if (typeof globalThis !== 'undefined') {
    globalThis.getFxPresetEffectId = getFxPresetEffectId;
}
if (typeof window !== 'undefined') {
    window.getFxPresetEffectId = getFxPresetEffectId;
}

// Node.js exports for tests
if (typeof module !== 'undefined' && module.exports) {
    module.exports = { DEFAULT_FX_PRESETS, escapeHtml: escapeHtmlFx, getFxPresetEffectId };
}
