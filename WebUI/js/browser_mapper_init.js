/**
 * @purpose createInitSawPatch y loadInitSawPatch: parche INIT SAW para reset.
 * Extraído de browser_mapper.js (B9b).
 */

/**
 * Crea la estructura y bytes de un Init Patch con oscilador de onda de sierra básico.
 * @param {string} [name='INIT SAW PATCH']
 * @returns {object} { name, unpackedBytes, meta }
 */
export function createInitSawPatch(name) {
    const patchName = name || 'INIT SAW PATCH';
    const b = new Uint8Array(242);
    // Escribir nombre en el campo oficial de SysEx (bytes 223-238)
    if (window.PatchNameValidator && typeof window.PatchNameValidator.writeIntoUnpacked === 'function') {
        window.PatchNameValidator.writeIntoUnpacked(b, patchName);
    } else {
        const safe = patchName.padEnd(16, ' ').slice(0, 16);
        for (let k = 0; k < 16; k++) {
            b[223 + k] = safe.charCodeAt(k);
        }
    }
    // DCO 1: Sierra pura al 100%, 8', pulso/sub/ruido desactivados
    b[14] = 1;   // osc1_range = 8'
    b[18] = 0;   // osc1_pulse_enable = false
    b[19] = 1;   // osc1_saw_enable = true
    b[21] = 0;   // osc1_sub_osc = 0
    b[22] = 0;   // osc1_sub_osc_volume = 0
    b[23] = 0;   // noise_volume = 0

    // DCO 2: Volumen 0 / desactivado
    b[24] = 1;   // osc2_range = 8'
    b[26] = 0;   // osc2_level = 0
    b[28] = 0;   // osc2_tone_mod = 0
    b[29] = 0;   // osc2_pitch_mod = 0

    // VCF (Filtro paso bajo totalmente abierto, sin resonancia)
    b[39] = 255; // vcf_cutoff = 100% abierto (255)
    b[40] = 0;   // hpf_freq = 0 (bypass)
    b[41] = 0;   // vcf_res = 0 (sin resonancia)
    b[42] = 0;   // vcf_env = 0
    b[43] = 0;   // vcf_lfo = 0
    b[44] = 0;   // vcf_kybd = 0
    b[52] = 0;   // hpf_boost = 0

    // Envolvente 1 (VCA Envelope) - Attack instantáneo, Sustain 100%, Release corto
    b[53] = 1;   // env1_attack = 1 (inmediato)
    b[54] = 255; // env1_decay = max
    b[55] = 255; // env1_sustain = 100%
    b[56] = 20;  // env1_release = short natural (~20)

    // Envolvente 2 (VCF Envelope)
    b[62] = 1;   // env2_attack = flat
    b[63] = 255; // env2_decay = max
    b[64] = 255; // env2_sustain = 100%
    b[65] = 20;  // env2_release = short natural

    // VCA Level
    b[80] = 204; // vca_level = 80%

    return {
        name: patchName,
        unpackedBytes: b,
        meta: (typeof window.createDefaultMeta === 'function') ? window.createDefaultMeta() : {}
    };
}

export function loadInitSawPatch() {
    const patchName = 'INIT SAW PATCH';
    const patch = createInitSawPatch(patchName);

    // Desvincular de ranuras de banco anteriores
    window.currentActivePatchIndex = -1;
    window.currentActivePatchName = patchName;
    window._currentPatchBankLabel = 'USER PATCH';
    window._twText = patchName;
    window._twBank = 'USER PATCH';

    if (getBridge()) {
        getBridge().parameterCache['patch_name'] = patchName;
    }

    if (typeof window.triggerMidiDump === 'function') {
        window.triggerMidiDump(patch);
    }

    const lcdText = document.getElementById('lcd-text');
    if (lcdText) {
        lcdText.innerHTML = '<span class="lcd-text-xl">' + patchName + '</span><br><span class="lcd-text-sub">USER PATCH</span>';
    }
    Logger.log('[Patch] New patch loaded (INIT SAW PATCH)');
}

if (typeof window !== 'undefined') {
    window.createInitSawPatch = createInitSawPatch;
    window.loadInitSawPatch = loadInitSawPatch;
}
