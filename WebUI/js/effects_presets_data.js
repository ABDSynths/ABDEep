/**
 * @purpose Built-in FX presets data and HTML escaping helper.
 * Extracted from effects_presets.js — pure data + pure utility function.
 */

const DEFAULT_FX_PRESETS = [
    // ── Existing presets (types 0–35) ──────────────────────────────────────
    {
        name: 'Lush Chorus-D',
        slot: 1,
        type: 29 / 56.0,
        gain: 1.0,
        params: [0.35, 0.40, 0.50, 0.20, 0.80, 0.10, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50],
        created: 1720000000000
    },
    {
        name: 'Stereo Delay PingPong',
        slot: 1,
        type: 22 / 56.0,
        gain: 0.8,
        params: [0.50, 0.75, 0.45, 0.30, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50],
        created: 1720000000001
    },
    {
        name: 'TC Deep Reverb Hall',
        slot: 1,
        type: 2 / 56.0,
        gain: 0.9,
        params: [0.15, 0.70, 0.80, 0.50, 0.35, 0.60, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50],
        created: 1720000000002
    },
    {
        name: 'Vintage Room Ambience',
        slot: 1,
        type: 4 / 56.0,
        gain: 1.0,
        params: [0.05, 0.35, 0.40, 0.60, 0.50, 0.50, 0.10, 0.90, 0.50, 0.50, 0.50, 0.50],
        created: 1720000000003
    },
    {
        name: 'Lush Stereo Phaser',
        slot: 1,
        type: 31 / 56.0,
        gain: 1.0,
        params: [0.20, 0.65, 0.40, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50],
        created: 1720000000004
    },
    // ── Advanced FX presets (types 36–56) ──────────────────────────────────
    // --- BBD Chorus (36) ---
    { name: 'Juno-106 Chorus I',    slot: 1, type: 36 / 56.0, gain: 1.0,  params: [0.05, 0.00, 0.00, 0.00, 0.65, 0.80, 0.45, 0.50, 0.50, 0.50, 0.50, 0.50], created: 1720000000010 },
    { name: 'Slow BBD Swirl',       slot: 1, type: 36 / 56.0, gain: 0.95, params: [0.10, 0.00, 0.00, 0.00, 0.55, 0.75, 0.35, 0.25, 0.50, 0.50, 0.50, 0.50], created: 1720000000011 },
    { name: 'Ensemble Triple',      slot: 1, type: 36 / 56.0, gain: 0.85, params: [0.08, 0.00, 0.00, 0.00, 0.70, 0.85, 0.60, 0.70, 0.50, 0.50, 0.50, 0.50], created: 1720000000012 },
    // --- Solina Ensemble (37) ---
    { name: 'Solina String Pad',    slot: 1, type: 37 / 56.0, gain: 1.0,  params: [0.00, 0.00, 0.00, 0.00, 0.60, 0.90, 0.40, 0.60, 0.50, 0.50, 0.50, 0.50], created: 1720000000020 },
    { name: 'Orchestral Warmth',    slot: 1, type: 37 / 56.0, gain: 0.9,  params: [0.00, 0.00, 0.00, 0.00, 0.55, 0.80, 0.30, 0.40, 0.50, 0.50, 0.50, 0.50], created: 1720000000021 },
    // --- Ring Modulator (38) ---
    { name: 'Bell Tone Metallic',   slot: 1, type: 38 / 56.0, gain: 0.75, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.70, 0.80, 0.20, 0.50, 0.50, 0.50, 0.50], created: 1720000000030 },
    { name: 'Alien Texture',        slot: 1, type: 38 / 56.0, gain: 0.70, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.65, 0.30, 0.90, 0.50, 0.50, 0.50, 0.50], created: 1720000000031 },
    // --- Space Echo (39) ---
    { name: 'RE-201 Dub Echo',      slot: 1, type: 39 / 56.0, gain: 0.85, params: [0.10, 0.60, 0.50, 0.30, 0.50, 0.70, 0.40, 0.80, 0.50, 0.50, 0.50, 0.50], created: 1720000000040 },
    { name: 'Tape Slap-Back',       slot: 1, type: 39 / 56.0, gain: 0.90, params: [0.02, 0.25, 0.15, 0.20, 0.50, 0.65, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50], created: 1720000000041 },
    { name: 'Self-Oscillate Trips', slot: 1, type: 39 / 56.0, gain: 0.80, params: [0.15, 0.80, 0.60, 0.40, 0.50, 0.90, 0.60, 0.95, 0.50, 0.50, 0.50, 0.50], created: 1720000000042 },
    // --- Tape Delay (40) ---
    { name: 'Warm Tape Echo',       slot: 1, type: 40 / 56.0, gain: 0.85, params: [0.05, 0.50, 0.35, 0.25, 0.50, 0.70, 0.45, 0.60, 0.50, 0.50, 0.50, 0.50], created: 1720000000050 },
    { name: 'Lo-Fi Degraded Tape',  slot: 1, type: 40 / 56.0, gain: 0.80, params: [0.05, 0.40, 0.30, 0.15, 0.50, 0.60, 0.80, 0.70, 0.50, 0.50, 0.50, 0.50], created: 1720000000051 },
    { name: 'Precision Tape',       slot: 1, type: 40 / 56.0, gain: 0.90, params: [0.03, 0.35, 0.25, 0.10, 0.50, 0.60, 0.20, 0.30, 0.50, 0.50, 0.50, 0.50], created: 1720000000052 },
    // --- Shimmer Delay (41) ---
    { name: 'Space Shimmer Cath.',  slot: 1, type: 41 / 56.0, gain: 0.80, params: [0.10, 0.85, 0.80, 0.50, 0.50, 0.75, 0.50, 0.40, 0.50, 0.50, 0.50, 0.50], created: 1720000000060 },
    { name: 'Ethereal Float',       slot: 1, type: 41 / 56.0, gain: 0.75, params: [0.20, 0.90, 0.90, 0.60, 0.50, 0.70, 0.35, 0.30, 0.50, 0.50, 0.50, 0.50], created: 1720000000061 },
    { name: 'Dark Shimmer',         slot: 1, type: 41 / 56.0, gain: 0.85, params: [0.15, 0.80, 0.75, 0.80, 0.50, 0.80, 0.55, 0.45, 0.50, 0.50, 0.50, 0.50], created: 1720000000062 },
    // --- Granular Delay (42) ---
    { name: 'Granular Frozen Sky',  slot: 1, type: 42 / 56.0, gain: 0.80, params: [0.10, 0.70, 0.85, 0.40, 0.50, 0.75, 0.70, 0.60, 0.50, 0.50, 0.50, 0.50], created: 1720000000070 },
    { name: 'Micro Grain Rain',     slot: 1, type: 42 / 56.0, gain: 0.85, params: [0.05, 0.60, 0.50, 0.30, 0.50, 0.65, 0.90, 0.80, 0.50, 0.50, 0.50, 0.50], created: 1720000000071 },
    { name: 'Pitch Scatter',        slot: 1, type: 42 / 56.0, gain: 0.75, params: [0.15, 0.65, 0.70, 0.35, 0.50, 0.70, 0.50, 0.90, 0.50, 0.50, 0.50, 0.50], created: 1720000000072 },
    // --- Pattern Freeze (43) ---
    { name: 'Rhythmic Stutter',     slot: 1, type: 43 / 56.0, gain: 0.80, params: [0.05, 0.30, 0.00, 0.00, 0.50, 0.60, 0.70, 0.50, 0.50, 0.50, 0.50, 0.50], created: 1720000000080 },
    { name: 'Evolving Texture',     slot: 1, type: 43 / 56.0, gain: 0.75, params: [0.20, 0.80, 0.50, 0.40, 0.50, 0.55, 0.60, 0.70, 0.50, 0.50, 0.50, 0.50], created: 1720000000081 },
    // --- Duck Delay (44) ---
    { name: 'Vocal Clarity Delay',  slot: 1, type: 44 / 56.0, gain: 0.85, params: [0.05, 0.40, 0.30, 0.25, 0.50, 0.65, 0.80, 0.40, 0.50, 0.50, 0.50, 0.50], created: 1720000000090 },
    { name: 'Pluck Duck Echo',      slot: 1, type: 44 / 56.0, gain: 0.90, params: [0.03, 0.30, 0.20, 0.15, 0.50, 0.60, 0.90, 0.30, 0.50, 0.50, 0.50, 0.50], created: 1720000000091 },
    { name: 'Ambient Duck',         slot: 1, type: 44 / 56.0, gain: 0.80, params: [0.15, 0.65, 0.55, 0.40, 0.50, 0.70, 0.70, 0.50, 0.50, 0.50, 0.50, 0.50], created: 1720000000092 },
    // --- Spectral Delay (45) ---
    { name: 'Spectral Blur',        slot: 1, type: 45 / 56.0, gain: 0.80, params: [0.10, 0.70, 0.60, 0.45, 0.80, 0.65, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50], created: 1720000000100 },
    { name: 'Freq Split Echo',      slot: 1, type: 45 / 56.0, gain: 0.85, params: [0.08, 0.55, 0.45, 0.30, 0.70, 0.60, 0.40, 0.70, 0.50, 0.50, 0.50, 0.50], created: 1720000000101 },
    // --- Frequency Shifter (46) ---
    { name: 'Metallic Ring',        slot: 1, type: 46 / 56.0, gain: 0.75, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.70, 0.65, 0.30, 0.50, 0.50, 0.50, 0.50], created: 1720000000110 },
    { name: 'Alien Sweep',          slot: 1, type: 46 / 56.0, gain: 0.70, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.65, 0.20, 0.85, 0.50, 0.50, 0.50, 0.50], created: 1720000000111 },
    // --- Harmonic Resonator (47) ---
    { name: 'Acoustic Body',        slot: 1, type: 47 / 56.0, gain: 0.85, params: [0.00, 0.35, 0.45, 0.20, 0.50, 0.60, 0.55, 0.40, 0.50, 0.50, 0.50, 0.50], created: 1720000000120 },
    { name: 'Harmonic Bloom',       slot: 1, type: 47 / 56.0, gain: 0.80, params: [0.10, 0.50, 0.60, 0.35, 0.50, 0.55, 0.40, 0.60, 0.50, 0.50, 0.50, 0.50], created: 1720000000121 },
    // --- Combulator (48) ---
    { name: 'Metallic Comb',        slot: 1, type: 48 / 56.0, gain: 0.80, params: [0.02, 0.30, 0.40, 0.15, 0.50, 0.65, 0.60, 0.70, 0.50, 0.50, 0.50, 0.50], created: 1720000000130 },
    { name: 'Resonant Modal',       slot: 1, type: 48 / 56.0, gain: 0.85, params: [0.05, 0.40, 0.50, 0.25, 0.50, 0.70, 0.45, 0.55, 0.50, 0.50, 0.50, 0.50], created: 1720000000131 },
    // --- MB Vocoder (49) ---
    { name: 'Classic Robot Voice',  slot: 1, type: 49 / 56.0, gain: 0.80, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.75, 0.80, 0.20, 0.50, 0.50, 0.50, 0.50], created: 1720000000140 },
    { name: 'Whisper Synth',        slot: 1, type: 49 / 56.0, gain: 0.85, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.70, 0.50, 0.50, 0.50, 0.50, 0.50, 0.50], created: 1720000000141 },
    { name: 'Metallic Vocoder',     slot: 1, type: 49 / 56.0, gain: 0.75, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.65, 0.90, 0.35, 0.50, 0.50, 0.50, 0.50], created: 1720000000142 },
    // --- OS Distortion (50) ---
    { name: 'Warm Saturation',      slot: 1, type: 50 / 56.0, gain: 0.75, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.60, 0.35, 0.40, 0.50, 0.50, 0.50, 0.50], created: 1720000000150 },
    { name: 'Crunch Guitar Amp',    slot: 1, type: 50 / 56.0, gain: 0.70, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.55, 0.70, 0.60, 0.50, 0.50, 0.50, 0.50], created: 1720000000151 },
    { name: 'Brickwall Limiter',    slot: 1, type: 50 / 56.0, gain: 0.80, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.65, 0.90, 0.25, 0.50, 0.50, 0.50, 0.50], created: 1720000000152 },
    // --- WaveShaper (51) ---
    { name: 'Soft Tanh Clip',       slot: 1, type: 51 / 56.0, gain: 0.80, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.70, 0.30, 0.30, 0.50, 0.50, 0.50, 0.50], created: 1720000000160 },
    { name: 'Hard Bit Crush',       slot: 1, type: 51 / 56.0, gain: 0.70, params: [0.00, 0.00, 0.00, 0.00, 0.50, 0.60, 0.85, 0.75, 0.50, 0.50, 0.50, 0.50], created: 1720000000161 },
    // --- FDN Reverb (52) ---
    { name: 'Dense Hall FDN',       slot: 1, type: 52 / 56.0, gain: 0.85, params: [0.10, 0.85, 0.90, 0.50, 0.75, 0.70, 0.45, 0.40, 0.50, 0.50, 0.50, 0.50], created: 1720000000170 },
    { name: 'Plate Diffuse',        slot: 1, type: 52 / 56.0, gain: 0.90, params: [0.05, 0.60, 0.50, 0.35, 0.90, 0.65, 0.35, 0.30, 0.50, 0.50, 0.50, 0.50], created: 1720000000171 },
    // --- Zita Reverb (53) ---
    { name: 'Clean Hall Zita',      slot: 1, type: 53 / 56.0, gain: 0.90, params: [0.05, 0.80, 0.85, 0.40, 0.50, 0.75, 0.40, 0.35, 0.50, 0.50, 0.50, 0.50], created: 1720000000180 },
    { name: 'Cathedral Long Tail',  slot: 1, type: 53 / 56.0, gain: 0.85, params: [0.15, 0.95, 0.95, 0.60, 0.50, 0.80, 0.50, 0.45, 0.50, 0.50, 0.50, 0.50], created: 1720000000181 },
    // --- Nimbus (54) ---
    { name: 'Nimbus Freeze',        slot: 1, type: 54 / 56.0, gain: 0.80, params: [0.15, 0.70, 0.80, 0.50, 0.50, 0.70, 0.60, 0.50, 0.50, 0.50, 0.50, 0.50], created: 1720000000190 },
    // --- Bonsai (55) ---
    { name: 'Lo-Fi Bonsai',         slot: 1, type: 55 / 56.0, gain: 0.80, params: [0.05, 0.40, 0.35, 0.20, 0.50, 0.60, 0.75, 0.80, 0.50, 0.50, 0.50, 0.50], created: 1720000000200 },
    // --- TreeMonster (56) ---
    { name: 'Treemonster Drift',    slot: 1, type: 56 / 56.0, gain: 0.75, params: [0.10, 0.50, 0.60, 0.30, 0.50, 0.55, 0.50, 0.70, 0.50, 0.50, 0.50, 0.50], created: 1720000000210 }
];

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
    if (!preset) return 0;
    if (typeof preset.effectId === 'number') return preset.effectId;
    if (typeof preset.typeId === 'number') return preset.typeId;

    if (typeof preset.name === 'string') {
        const lower = preset.name.toLowerCase().trim();
        for (const key of Object.keys(DM_NAME_TO_DSP_ID)) {
            if (lower.startsWith(key) || lower.startsWith(key + ' ') || lower.startsWith(key + '(')) {
                return DM_NAME_TO_DSP_ID[key];
            }
        }
    }

    const raw = preset.type;
    if (typeof raw !== 'number') return 0;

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
