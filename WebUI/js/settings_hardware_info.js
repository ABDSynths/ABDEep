/**
 * @purpose Update hardware info fields in Settings modal from dualMidiBridge.
 * Extraído de settings_modal_core.js.
 */

/**
 * Render the read-only DSP calibration constants panel in the Advanced tab.
 * @param {object} dspCalibration - map of {name: {value, unit}} from getBuildInfo()
 */
function renderDspCalibration(dspCalibration) {
    const container = document.getElementById('settings-dsp-calibration');
    if (!container) { return; }

    const names = Object.keys(dspCalibration || {}).sort();
    if (names.length === 0) {
        container.textContent = 'No calibration data available.';
        return;
    }

    container.textContent = '';
    names.forEach(function (name) {
        const entry = dspCalibration[name] || {};
        const val = typeof entry.value === 'number' ? Number(entry.value.toFixed(4)) : entry.value;
        const unit = entry.unit ? ' ' + entry.unit : '';
        const row = document.createElement('div');
        row.style.display = 'flex';
        row.style.justifyContent = 'space-between';
        row.style.gap = '10px';
        const nameEl = document.createElement('span');
        nameEl.textContent = name;
        nameEl.style.color = 'var(--text-dim)';
        const valEl = document.createElement('span');
        valEl.textContent = String(val) + unit;
        valEl.style.color = 'var(--text-secondary)';
        row.appendChild(nameEl);
        row.appendChild(valEl);
        container.appendChild(row);
    });
}

function updateSettingsHardwareInfo() {
    const bridge = getBridge();
    if (!bridge) { return; }
    const info = bridge.getHardwareInfo();
    if (!info) { return; }

    const setText = (id, txt) => {
        const el = document.getElementById(id);
        if (el) { el.textContent = txt; }
    };
    const getGlobal = (key) => (bridge.getGlobalParameter
        ? bridge.getGlobalParameter(key)
        : bridge.parameterCache && bridge.parameterCache[key]);

    // Fetch build model from JUCE native bridge
    if (window.juce && typeof window.juce.getBuildInfo === 'function') {
        window.juce.getBuildInfo().then(function(res) {
            if (!res) { return; }
            if (res.model) {
                window.buildModel = res.model;
                setText('settings-build-model', res.model);
                if (typeof window._applyVoicingConstraint === 'function') { window._applyVoicingConstraint(); }
            }
            if (res.buildNumber) {
                setText('about-build-label', 'Version v0.1 | Build ' + res.buildNumber);
                setText('app-build-label', 'v0.1 b' + res.buildNumber);
            }
            if (res.dspCalibration) { renderDspCalibration(res.dspCalibration); }
        });
    } else {
        window.buildModel = 'Classic';
        setText('settings-build-model', window.buildModel);
        if (typeof window._applyVoicingConstraint === 'function') { window._applyVoicingConstraint(); }
    }

    setText('settings-synth-host-version', info.hostVersion || '-');
    setText('settings-synth-voice-version', info.voiceVersion || '-');
    setText('settings-synth-dsp-version', info.dspVersion || '-');
    setText('settings-synth-boot-version', info.bootVersion || '-');
    setText('settings-synth-wifi-version', info.wifiVersion || '-');

    const devIdText = info.deviceId !== '-' ? String(parseInt(info.deviceId, 10) + 1) : '-';
    const chText = info.midiChannel ? String(info.midiChannel) : '-';
    setText('settings-synth-device-id', devIdText);
    setText('settings-synth-midi-channel', chText);
    setText('settings-global-device-id', devIdText);
    setText('settings-global-midi-channel', chText);

    const deviceIdSelect = document.getElementById('settings-device-id');
    if (deviceIdSelect && info.deviceId !== '-') { deviceIdSelect.value = devIdText; }

    setText('settings-connection-type',
        info.connectionType !== '-' && bridge._connected ? 'DeepMind 12 (' + info.connectionType + ')' : 'No Hardware');

    const midiChSel = document.getElementById('settings-midi-channel');
    if (midiChSel && info.midiChannel) {
        midiChSel.value = chText;
        if (bridge.midiChannel !== info.midiChannel) {
            bridge.midiChannel = info.midiChannel;
            localStorage.setItem('abd-eep-midi-channel', chText);
        }
    }

    const globalTune = getGlobal('global_tune');
    const formattedTune = globalTune !== undefined
        ? (Math.round(globalTune * 255 - 128) > 0 ? '+' : '') + Math.round(globalTune * 255 - 128) + '\u00A2'
        : null;
    const masterTuneSel = document.getElementById('settings-master-tune');
    if (masterTuneSel && formattedTune !== null) { masterTuneSel.value = formattedTune; }
    setText('settings-global-master-tune', formattedTune !== null ? formattedTune : '-');

    const transposeVal = getGlobal('transpose');
    const transpText = transposeVal !== undefined ? String(Math.round(transposeVal * 96 - 48)) : null;
    const transposeSel = document.getElementById('settings-transpose');
    if (transposeSel && transpText !== null) { transposeSel.value = transpText; }
    setText('settings-global-transpose', transpText !== null ? transpText + ' st' : '-');

    const velCurveSel = document.getElementById('settings-velocity-curve');
    const velCurveVal = getGlobal('velocity_curve');
    if (velCurveSel && velCurveVal !== undefined) {
        const VEL_CURVE_MAP = ['normal', 'soft', 'hard', 'linear', 'fixed'];
        velCurveSel.value = VEL_CURVE_MAP[Math.round(velCurveVal * 4)] || 'normal';
    }

    const pedalPolSel = document.getElementById('settings-pedal-polarity');
    const pedalPolVal = getGlobal('pedal_polarity');
    if (pedalPolSel && pedalPolVal !== undefined) {
        pedalPolSel.value = pedalPolVal > 0.5 ? 'norm-closed' : 'norm-open';
    }

    const lcdContrastSlider = document.getElementById('settings-lcd-contrast');
    const lcdContrastNorm = getGlobal('lcd_contrast');
    if (lcdContrastSlider && lcdContrastNorm !== undefined) {
        const pctVal = Math.round(lcdContrastNorm * 100);
        lcdContrastSlider.value = String(pctVal);
        setText('settings-lcd-contrast-val', pctVal + '%');
        if (typeof window.updateLcdContrast === 'function') { window.updateLcdContrast(pctVal); }
    }

    const statusEl = document.getElementById('settings-global-status');
    if (statusEl) {
        const hasGlobalDump = bridge._hardwareInfo && bridge._hardwareInfo.globalDumpBytes;
        statusEl.classList.remove('status-success', 'status-warning', 'status-error');
        if (bridge._connected && hasGlobalDump) {
            statusEl.textContent = 'Global Dump loaded';
            statusEl.classList.add('status-success');
        } else if (bridge._connected) {
            statusEl.textContent = 'Awaiting Global Dump...';
            statusEl.classList.add('status-warning');
        } else {
            statusEl.textContent = 'Hardware disconnected';
            statusEl.classList.add('status-error');
        }
    }
}

// Expose to window
window.updateSettingsHardwareInfo = updateSettingsHardwareInfo;
window._updateSettingsHardwareInfo = updateSettingsHardwareInfo; // legacy alias
window.renderDspCalibration = renderDspCalibration;
