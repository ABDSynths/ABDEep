/**
 * @purpose MIDI parameter change router, HPF Boost / VCA Mode buttons, SysEx hex byte updater.
 * @purpose_en Routes parameter changes from bridge to sliders, LEDs, LCD, and hex display; handles toggle buttons.
 */

// ── LCD timeout helper ──
function _getLcdTimeoutMs() {
    const saved = localStorage.getItem('abd-eep-lcd-timeout');
    if (saved === null) { return 2000; }
    if (saved === 'off') { return null; }
    const ms = parseInt(saved, 10);
    return isNaN(ms) ? 2000 : ms;
}

// eslint-disable-next-line no-unused-vars -- called from initUIControls
function initMidiRouter() {
    window.setLcdParamDisplayTimer = function _setLcdParamDisplayTimer(lcdEl) {
        lcdEl._ctrlLcdRestore = null;
    };

    function _updateHexByteForParam(paramId, normalizedVal) {
        const bridge = getBridge();
        if (!bridge) { return; }
        const byteOffset = bridge.paramToByteOffset[paramId];
        if (byteOffset === undefined) { return; }

        if (!window._liveUnpackedBytes) {
            window._liveUnpackedBytes = window._lastUnpackedBytes
                ? new Uint8Array(window._lastUnpackedBytes) : new Uint8Array(242);
        }

        const rawVal = bridge._normalizedToRaw(byteOffset, normalizedVal);
        window._liveUnpackedBytes[byteOffset] = rawVal;
        if (window._lastUnpackedBytes && window._lastUnpackedBytes[byteOffset] !== undefined) {
            window._lastUnpackedBytes[byteOffset] = rawVal;
        }
        if (typeof window.updateLiveSysExInspector === 'function') {
            window.updateLiveSysExInspector(window._liveUnpackedBytes);
        }

        const byteEl = document.querySelector('.hex-byte[data-idx="' + byteOffset + '"]');
        if (byteEl) {
            byteEl.textContent = rawVal.toString(16).toUpperCase().padStart(2, '0');
            byteEl.classList.add('changed');
            if (byteEl._changeTimer) { clearTimeout(byteEl._changeTimer); }
            byteEl._changeTimer = setTimeout(function () {
                byteEl.classList.remove('changed');
                byteEl._changeTimer = null;
            }, 1200);
        }
    }

    if (getBridge()) {
        const DYNAMIC_SLIDER_IDS = [
            'env-ctrl-attack', 'env-ctrl-decay', 'env-ctrl-sustain', 'env-ctrl-release',
            'osc-ctrl-pitchmod', 'osc-ctrl-pwm-tone', 'osc-ctrl-pitch', 'osc-ctrl-level',
            'lfo-ctrl-rate', 'lfo-ctrl-delay',
        ];
        getBridge().onParameterChanged(function (paramId, val) {
            const sliderUnits = Array.from(document.querySelectorAll('[data-param="' + paramId + '"] .v-slider'));
            for (const elId of DYNAMIC_SLIDER_IDS) {
                const container = document.getElementById(elId);
                if (container && container.getAttribute('data-param') === paramId) {
                    const sliderEl = container.querySelector('.v-slider');
                    if (sliderEl && !sliderUnits.includes(sliderEl)) { sliderUnits.push(sliderEl); }
                }
            }

            sliderUnits.forEach(function (sliderUnit) {
                const handle = sliderUnit.querySelector('.handle');
                if (handle) {
                    const rect = sliderUnit.getBoundingClientRect();
                    const height = rect.height > 0 ? rect.height : (sliderUnit.clientHeight > 0 ? sliderUnit.clientHeight : 100);
                    handle.style.top = ((1.0 - val) * (height - 16)) + 'px';
                }
            });

            document.querySelectorAll('[data-param="' + paramId + '"] .led').forEach(function (ledUnit) {
                ledUnit.classList.toggle('active', val > 0.5);
            });

            if (paramId === 'hpf_boost_enable') {
                const boostBtn = document.getElementById('hpf-boost-btn');
                if (boostBtn) {
                    const active = val > 0.5;
                    boostBtn.classList.add('hpf-boost-btn');
                    boostBtn.classList.toggle('is-active', active);
                    boostBtn.innerText = active ? 'BOOST ON' : 'BOOST OFF';
                }
            }

            if (paramId === 'vca_mode') {
                try { localStorage.setItem('abd-eep-vca-mode', val > 0.5 ? 'ballsy' : 'transparent'); } catch (e) {}
                const modeBtn = document.getElementById('vca-mode-btn');
                if (modeBtn) {
                    const active = val > 0.5;
                    modeBtn.classList.add('vca-mode-btn');
                    modeBtn.classList.toggle('is-active', active);
                    modeBtn.innerText = active ? 'BALLSY' : 'TRANSPARENT';
                }
            }

            if (paramId === 'patch_name' && typeof val === 'string') {
                window._twText = val.toUpperCase();
                window._twBank = (window.currentActiveBank || '').toUpperCase();
            } else if (!window._isApplyingPresetDump && paramId !== 'seq_current_value'
                && paramId !== 'seq_current_step' && paramId !== 'seq_current_step_skip') {
                const midiInfo = (window.MIDI_NRPN_MAP && window.MIDI_NRPN_MAP[paramId]) || 'MIDI CONTROLLER';
                const lcdText = document.getElementById('lcd-text');
                if (lcdText) {
                    const displayVal = typeof window.formatParamValue === 'function'
                        ? window.formatParamValue(paramId, val) : val.toFixed(2);
                    const html = '<span class="lcd-label">' + midiInfo + '</span><br><strong>'
                        + paramId.toUpperCase() + '</strong><br><span class="lcd-value">' + displayVal + '</span>';
                    if (typeof window.lcdFadeUpdate === 'function') { window.lcdFadeUpdate(lcdText, html, paramId); }
                }
            }

            if (!window._isApplyingPresetDump) { _updateHexByteForParam(paramId, val); }
        });
    }

    function _bindToggleParamBtn(btnId, paramId) {
        const btn = document.getElementById(btnId);
        if (!btn) { return; }
        btn.addEventListener('click', function () {
            const bridge = getBridge();
            if (!bridge) { return; }
            const nextVal = (bridge.parameterCache[paramId] || 0.0) > 0.5 ? 0.0 : 1.0;
            bridge.setParameter(paramId, nextVal);
            bridge.handleParameterChangeFromBackend(paramId, nextVal);
        });
    }

    _bindToggleParamBtn('hpf-boost-btn', 'hpf_boost_enable');
    _bindToggleParamBtn('vca-mode-btn', 'vca_mode');
}
