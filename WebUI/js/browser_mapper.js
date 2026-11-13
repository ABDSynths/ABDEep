// eslint-disable-next-line no-var
var Logger = globalThis.Logger || console;

/**
 * @purpose Maps raw SysEx payload bytes to normalized UI parameters, updating parameterCache,
 *          C++ DSP APVTS, and Web Audio WASM bridge synchronously upon patch selection.
 * @purpose_en SysEx byte-to-parameter mapper and engine synchronizer.
 */

/**
 * Returns the hardware maximum value for a given FX type (1..35) and parameter index (0..11),
 * matching `PatchByteCodec::fxParamHardwareMax` in `Source/Core/PatchByteCodec.h`.
 */
function fxParamHardwareMax(fxType, paramIndex) {
    switch (fxType) {
        case 1: // HallRev
        case 2: // PlateRev
        case 3: // RichPltRev
        case 4: // AmbVerb
        case 5: // GatedRev
        case 6: // ReverseRev
        case 26: // ChamberRev
        case 27: // RoomRev
            if (paramIndex === 1) { return 50.0; }
            if (paramIndex === 2) { return 60.0; }
            if (paramIndex === 3) { return 50.0; }
            if (paramIndex === 4 && fxType !== 3 && fxType !== 5) { return 50.0; }
            if (paramIndex === 6 || paramIndex === 7) { return 50.0; }
            return 100.0;
        case 7: // RackAmp
            if (paramIndex === 8) { return 1.0; }
            return 40.0;
        case 8: // MoodFilter
            if (paramIndex === 1 || paramIndex === 2) { return 50.0; }
            if (paramIndex === 4) { return 3.0; }
            if (paramIndex === 6) { return 6.0; }
            if (paramIndex === 9 || paramIndex === 10) { return 50.0; }
            if (paramIndex === 11) { return 1.0; }
            return 100.0;
        case 9: // Phaser
            if (paramIndex === 1) { return 140.0; }
            if (paramIndex === 2 || paramIndex === 3) { return 60.0; }
            if (paramIndex === 4) { return 12.0; }
            if (paramIndex === 6 || paramIndex === 8 || paramIndex === 9 || paramIndex === 11) { return 40.0; }
            if (paramIndex === 7 || paramIndex === 10) { return 128.0; }
            return 100.0;
        case 10: // Chorus
        case 11: // Flanger
            if (paramIndex >= 1 && paramIndex <= 4) { return 50.0; }
            if (paramIndex >= 6) { return 50.0; }
            return 100.0;
        case 12: // ModDlyRev
            if (paramIndex === 0) { return 200.0; }
            if (paramIndex === 1) { return 3.0; }
            if (paramIndex >= 2 && paramIndex <= 4) { return 50.0; }
            if (paramIndex === 6) { return 1.0; }
            if (paramIndex === 7) { return 2.0; }
            if (paramIndex === 8) { return 20.0; }
            if (paramIndex === 9 || paramIndex === 10) { return 40.0; }
            return 100.0;
        case 13: // Delay
            if (paramIndex === 1) { return 255.0; }
            if (paramIndex === 2) { return 3.0; }
            if (paramIndex === 3 || paramIndex === 4) { return 8.0; }
            if (paramIndex === 5) { return 200.0; }
            if (paramIndex >= 6) { return 50.0; }
            return 100.0;
        case 14: // 3TapDelay
            if (paramIndex === 1 || paramIndex === 3 || paramIndex === 5 || paramIndex === 8) { return 50.0; }
            if (paramIndex === 2 || paramIndex === 6 || paramIndex === 9) { return 40.0; }
            if (paramIndex === 4 || paramIndex === 7) { return 8.0; }
            if (paramIndex === 10) { return 1.0; }
            return 100.0;
        case 15: // 4TapDelay
            if (paramIndex === 1 || paramIndex === 2 || paramIndex === 5 || paramIndex === 7 || paramIndex === 9) { return 50.0; }
            if (paramIndex === 3) { return 6.0; }
            if (paramIndex === 4 || paramIndex === 6 || paramIndex === 8) { return 8.0; }
            if (paramIndex === 10) { return 1.0; }
            return 100.0;
        case 16: // RotarySpkr
            if (paramIndex === 2 || paramIndex === 3) { return 50.0; }
            if (paramIndex === 4) { return 40.0; }
            if (paramIndex === 6 || paramIndex === 7) { return 1.0; }
            return 100.0;
        case 17: // Chorus-D
            if (paramIndex === 2) { return 100.0; }
            return 1.0;
        case 18: // Enhancer
            if (paramIndex <= 7) { return 50.0; }
            if (paramIndex === 8) { return 1.0; }
            return 100.0;
        case 19: // EdisonEX1
            if (paramIndex <= 2) { return 1.0; }
            if (paramIndex >= 3 && paramIndex <= 7) { return 50.0; }
            return 100.0;
        case 20: // Auto Pan
            if (paramIndex === 1) { return 36.0; }
            if (paramIndex >= 2 && paramIndex <= 5) { return 20.0; }
            if (paramIndex >= 6 && paramIndex <= 8) { return 40.0; }
            return 100.0;
        case 21: // T-RayDelay
            if (paramIndex === 3 || paramIndex === 4) { return 50.0; }
            return 100.0;
        case 22: // tcDeepRvrb
            if (paramIndex === 0) { return 10.0; }
            if (paramIndex === 3) { return 150.0; }
            return 100.0;
        case 23: // flangVerb
        case 24: // chorusVerb
            if (paramIndex >= 1 && paramIndex <= 10) { return 50.0; }
            return 100.0;
        case 25: // delayVerb
            if (paramIndex === 0) { return 151.0; }
            if (paramIndex === 1) { return 13.0; }
            if (paramIndex >= 2 && paramIndex <= 10) { return 50.0; }
            return 100.0;
        case 28: // vintageRev
            if (paramIndex === 11) { return 1.0; }
            return 100.0;
        case 29: // dualPitch
        case 35: // vintgPitch
            if (paramIndex === 0 || paramIndex === 6) { return 24.0; }
            if (paramIndex === 4 || paramIndex === 10) { return 40.0; }
            if (paramIndex === 11) { return 50.0; }
            return 100.0;
        case 30: // midasEQ
            if (paramIndex === 0 || paramIndex === 2 || paramIndex === 5 || paramIndex === 8) { return 50.0; }
            if (paramIndex === 10) { return 1.0; }
            return 100.0;
        case 31: // fairComp
            if (paramIndex === 0) { return 3.0; }
            if (paramIndex === 1 || paramIndex === 7) { return 40.0; }
            if (paramIndex === 3 || paramIndex === 9) { return 5.0; }
            if (paramIndex === 5 || paramIndex === 11) { return 25.0; }
            if (paramIndex === 6) { return 40.0; }
            return 100.0;
        case 32: // mulBndDist
            if (paramIndex === 1) { return 5.0; }
            if (paramIndex >= 2 && paramIndex <= 9) { return 50.0; }
            if (paramIndex === 10) { return 11.0; }
            if (paramIndex === 11) { return 50.0; }
            return 100.0;
        case 33: // noiseGate
            if (paramIndex === 0 || (paramIndex >= 2 && paramIndex <= 4)) { return 50.0; }
            if (paramIndex === 5) { return 12.0; }
            if (paramIndex === 6) { return 2.0; }
            if (paramIndex === 7) { return 1.0; }
            return 100.0;
        case 34: // decimDelay
            if (paramIndex === 3 || paramIndex === 4) { return 8.0; }
            if (paramIndex === 5) { return 24.0; }
            if (paramIndex === 8) { return 3.0; }
            if (paramIndex === 9 || paramIndex === 10) { return 50.0; }
            if (paramIndex === 11) { return 1.0; }
            return 100.0;
        default:
            return 100.0;
    }
}
window.fxParamHardwareMax = fxParamHardwareMax;

/**
 * Context-aware conversion from a 242-byte DeepMind 12 SysEx dump to normalized [0..1],
 * matching `PatchByteCodec::rawPatchByteToNormalized` in C++.
 */
function rawPatchByteToNormalized(patchBytes, byteOffset) {
    if (!patchBytes) { return 0.0; }
    const raw = patchBytes[byteOffset] !== undefined ? patchBytes[byteOffset] : 0;

    if (byteOffset === 35) {
        return Math.max(0.0, Math.min(1.0, raw / 13.0));
    }
    if (byteOffset >= 218 && byteOffset <= 221) {
        return Math.max(0.0, Math.min(1.0, raw / 100.0));
    }
    if (byteOffset >= 167 && byteOffset <= 178) {
        const maxVal = fxParamHardwareMax(patchBytes[166] || 0, byteOffset - 167);
        return Math.max(0.0, Math.min(1.0, raw / maxVal));
    }
    if (byteOffset >= 180 && byteOffset <= 191) {
        const maxVal = fxParamHardwareMax(patchBytes[179] || 0, byteOffset - 180);
        return Math.max(0.0, Math.min(1.0, raw / maxVal));
    }
    if (byteOffset >= 193 && byteOffset <= 204) {
        const maxVal = fxParamHardwareMax(patchBytes[192] || 0, byteOffset - 193);
        return Math.max(0.0, Math.min(1.0, raw / maxVal));
    }
    if (byteOffset >= 206 && byteOffset <= 217) {
        const maxVal = fxParamHardwareMax(patchBytes[205] || 0, byteOffset - 206);
        return Math.max(0.0, Math.min(1.0, raw / maxVal));
    }
    return window.BRIDGE_PARAM_MAPS.rawToNormalized(byteOffset, raw);
}
window.rawPatchByteToNormalized = rawPatchByteToNormalized;

function triggerMidiDump(patch) {
    if (!patch || !patch.unpackedBytes) {
        Logger.warn('[triggerMidiDump] Invalid patch or missing unpackedBytes');
        return;
    }

    if (window._exitCompareMode && typeof window._exitCompareMode === 'function') {
        window._exitCompareMode();
    }
    Logger.log('[triggerMidiDump] Loading preset:', patch.name);
    
    if (getBridge()) {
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

    // Custom defaults
    mappings['chord_enable'] = 0.0;
    mappings['poly_chord_enable'] = 0.0;
    mappings['chord_key'] = 0.0;
    mappings['chord_type'] = 0.0;

    // ModMatrix Extended Slots (9..32)
    const patchParams = patch.params || patch.parameterState || {};
    for (let slot = 9; slot <= 32; slot++) {
        const srcVal = patchParams[`mod_matrix_slot${slot}_src`] !== undefined ? patchParams[`mod_matrix_slot${slot}_src`] : 0.0;
        const destVal = patchParams[`mod_matrix_slot${slot}_dest`] !== undefined ? patchParams[`mod_matrix_slot${slot}_dest`] : 0.0;
        const depthVal = patchParams[`mod_matrix_slot${slot}_depth`] !== undefined ? patchParams[`mod_matrix_slot${slot}_depth`] : 0.5;

        mappings[`mod_matrix_slot${slot}_src`] = srcVal;
        mappings[`mod_matrix_slot${slot}_dest`] = destVal;
        mappings[`mod_matrix_slot${slot}_depth`] = depthVal;
    }

    // Synchronously populate parameterCache and invoke callbacks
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

    // Notify C++ backend or bridge callbacks
    window._isApplyingPresetDump = true;
    if (getBridge()) {
        paramEntries.forEach(([paramId, rawVal]) => {
            const val = Math.max(0, Math.min(1, rawVal));
            if (getBridge().isJuce) {
                try {
                    getBridge().setParameter(paramId, val, true);
                } catch (e) {}
            }
            if (!getBridge().isJuce) { getBridge().onParameterChangedCallbacks.forEach(cb => {
                try { cb(paramId, val); } catch (e) {}
            }); }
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
    } catch(e) {}

    // Clear dirty flag on patch load (from browser, program change, or SysEx dump)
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

    // Refresh UI sliders and controls for the loaded preset
    try {
        if (typeof window.updateLfoSlidersFromCurrentPreset === 'function') { window.updateLfoSlidersFromCurrentPreset(); }
        if (typeof window.updateEnvSlidersFromCurrentPreset === 'function') { window.updateEnvSlidersFromCurrentPreset(); }
        if (typeof window.updateOscSlidersFromCurrentPreset === 'function') { window.updateOscSlidersFromCurrentPreset(); }
        if (typeof updateSysExMonitor === 'function') { updateSysExMonitor(patch.unpackedBytes); }
        if (getBridge() && getBridge().isJuce && window.juce && typeof window.juce.setPresetName === 'function') {
            try { window.juce.setPresetName(patch.name || 'Init Program'); } catch (e) {}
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
