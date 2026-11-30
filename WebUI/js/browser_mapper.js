/* global rawPatchByteToNormalized */
// eslint-disable-next-line no-var
var Logger = globalThis.Logger || console;

/**
 * @purpose Maps raw SysEx payload bytes to normalized UI parameters, updating parameterCache,
 *          C++ DSP APVTS, and Web Audio WASM bridge synchronously upon patch selection.
 * @purpose_en SysEx byte-to-parameter mapper and engine synchronizer.
 */

function triggerMidiDump(patch) {
    if (!patch || !patch.unpackedBytes) {
        Logger.warn('[triggerMidiDump] Invalid patch or missing unpackedBytes');
        return;
    }

    if (window._exitCompareMode && typeof window._exitCompareMode === 'function') {
        window._exitCompareMode();
    }
    Logger.log('[triggerMidiDump] Loading preset:', patch.name);

    window.currentActivePatchName = patch.name;
    if (getBridge()) {
        getBridge().parameterCache['patch_name'] = patch.name;
        if (typeof getBridge()._resetNrpnCache === 'function') {
            getBridge()._resetNrpnCache();
        } else {
            getBridge()._lastNrpnMsb = null;
            getBridge()._lastNrpnLsb = null;
            getBridge()._lastNrpnValue = null;
            getBridge()._lastNrpnByte = null;
            getBridge()._nrpnInMsb = null;
            getBridge()._nrpnInLsb = null;
            getBridge()._nrpnInDataMsb = 0;
            getBridge()._nrpnInTimestamp = 0;
        }
    }

    const lcdText = document.getElementById('lcd-text');
    if (lcdText) { lcdText.innerText = patch.name.toUpperCase(); }

    if (getBridge() && getBridge().midiOutput) {
        try {
            const packedPayload = window.pack8to7(patch.unpackedBytes);
            const sysexMessage = new Uint8Array(291);
            sysexMessage[0] = 0xF0;
            sysexMessage[1] = 0x00;
            sysexMessage[2] = 0x20;
            sysexMessage[3] = 0x32;
            sysexMessage[4] = 0x20;
            sysexMessage[5] = 0x7F;
            sysexMessage[6] = 0x02;
            sysexMessage[7] = 0x07;
            sysexMessage.set(packedPayload, 8);
            sysexMessage[290] = 0xF7;
            getBridge().midiOutput.send(sysexMessage);
        } catch (e) {
            Logger.warn('[triggerMidiDump] Error sending MIDI SysEx to HW:', e);
        }
    }

    const b = patch.unpackedBytes;
    const mappings = {};
    if (window.BRIDGE_PARAM_MAPS) {
        for (const [paramId, byteOffset] of Object.entries(window.BRIDGE_PARAM_MAPS.PARAM_TO_BYTE_OFFSET)) {
            if (byteOffset < 300) {
                mappings[paramId] = rawPatchByteToNormalized(b, byteOffset);
            }
        }
    }

    mappings['chord_enable'] = 0.0;
    mappings['poly_chord_enable'] = 0.0;
    mappings['chord_key'] = 0.0;
    mappings['chord_type'] = 0.0;

    const patchParams = patch.params || patch.parameterState || {};
    for (let slot = 9; slot <= 32; slot++) {
        const srcVal = patchParams[`mod_matrix_slot${slot}_src`] !== undefined ? patchParams[`mod_matrix_slot${slot}_src`] : 0.0;
        const destVal = patchParams[`mod_matrix_slot${slot}_dest`] !== undefined ? patchParams[`mod_matrix_slot${slot}_dest`] : 0.0;
        const depthVal = patchParams[`mod_matrix_slot${slot}_depth`] !== undefined ? patchParams[`mod_matrix_slot${slot}_depth`] : 0.5;

        mappings[`mod_matrix_slot${slot}_src`] = srcVal;
        mappings[`mod_matrix_slot${slot}_dest`] = destVal;
        mappings[`mod_matrix_slot${slot}_depth`] = depthVal;
    }

    const paramEntries = Object.entries(mappings);
    paramEntries.forEach(([paramId, rawVal]) => {
        try {
            const val = Math.max(0, Math.min(1, rawVal));
            if (getBridge()) {
                getBridge().parameterCache[paramId] = val;
            }
            if (window.wasmBridge && typeof window.wasmBridge.setParameter === 'function') {
                window.wasmBridge.setParameter(paramId, val);
            }
        } catch (e) {
            Logger.warn('[triggerMidiDump] Error updating cache for', paramId, e);
        }
    });

    window._isApplyingPresetDump = true;
    if (getBridge()) {
        paramEntries.forEach(([paramId, rawVal]) => {
            const val = Math.max(0, Math.min(1, rawVal));
            if (getBridge().isJuce) {
                try {
                    getBridge().setParameter(paramId, val, true);
                } catch (e) { /* ignore */ }
            }
            if (!getBridge().isJuce) {
                getBridge().onParameterChangedCallbacks.forEach(cb => {
                    try { cb(paramId, val); } catch (e) { /* ignore */ }
                });
            }
        });
    }

    try {
        const savedVcaMode = localStorage.getItem('abd-eep-vca-mode');
        if (savedVcaMode && getBridge()) {
            const vcaVal = savedVcaMode === 'ballsy' ? 1.0 : 0.0;
            getBridge().parameterCache['vca_mode'] = vcaVal;
            if (getBridge().isJuce) {
                getBridge().setParameter('vca_mode', vcaVal, true);
            }
        }
    } catch (e) { /* ignore */ }

    if (getBridge()) {
        getBridge().parameterCache['patch_dirty'] = 0;
        if (getBridge().isJuce && window.juce && typeof window.juce.setParameter === 'function') {
            window.juce.setParameter('patch_dirty', 0);
        }
    }

    window._isApplyingPresetDump = false;
    window._lastUnpackedBytes = patch.unpackedBytes;
    window._liveUnpackedBytes = patch.unpackedBytes ? new Uint8Array(patch.unpackedBytes) : null;
    window._lastPresetName = patch.name;

    try {
        if (typeof window.updateLfoSlidersFromCurrentPreset === 'function') { window.updateLfoSlidersFromCurrentPreset(); }
        if (typeof window.updateEnvSlidersFromCurrentPreset === 'function') { window.updateEnvSlidersFromCurrentPreset(); }
        if (typeof window.updateOscSlidersFromCurrentPreset === 'function') { window.updateOscSlidersFromCurrentPreset(); }
        if (typeof updateSysExMonitor === 'function') { updateSysExMonitor(patch.unpackedBytes); }
        if (getBridge() && getBridge().isJuce && window.juce && typeof window.juce.setPresetName === 'function') {
            try { window.juce.setPresetName(patch.name || 'Init Program'); } catch (e) { /* ignore */ }
        }
        if (typeof window.syncDetailPanelControls === 'function') { window.syncDetailPanelControls(); }
        if (typeof window.syncFxModalUI === 'function') { window.syncFxModalUI(); }
        if (typeof window.syncModMatrixUIFromState === 'function') { window.syncModMatrixUIFromState(); }
        if (typeof window.syncArpModalUI === 'function') { window.syncArpModalUI(); }
        if (typeof window.syncSeqModalUI === 'function') { window.syncSeqModalUI(); }
        if (typeof window.bindAllPanelControls === 'function') { window.bindAllPanelControls(); }
    } catch (e) {
        Logger.warn('[triggerMidiDump] Error updating sliders', e);
    }
}

window.triggerMidiDump = triggerMidiDump;

/**
 * Crea la estructura y bytes de un Init Patch con oscilador de onda de sierra básico.
 * @param {string} [name='INIT SAW PATCH']
 * @returns {object} { name, unpackedBytes, meta }
 */
function createInitSawPatch(name) {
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

function loadInitSawPatch() {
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

window.createInitSawPatch = createInitSawPatch;
window.loadInitSawPatch = loadInitSawPatch;
