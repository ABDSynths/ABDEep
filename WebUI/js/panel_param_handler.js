/**
 * @purpose Manejador de cambios de parámetros en tiempo real para el panel de edición.
 * Los handlers específicos de LFO, VCA, ENV, HPF, VCF y OSC se han extraído a
 * panel_param_handler_voice.js y panel_param_handler_filters.js.
 * Extraído de panel_edit.js como parte de la modularización.
 */

function _updateSliderHandle(sliderEl, val) {
    if (!sliderEl) { return; }
    const handle = sliderEl.querySelector('.handle');
    const rect = sliderEl.getBoundingClientRect();
    if (rect.height > 0 && handle) {
        handle.style.top = ((1.0 - val) * (rect.height - 16)) + 'px';
    }
}
window._updateSliderHandle = _updateSliderHandle;

function _setLedActive(container, selector, idx) {
    container.querySelectorAll(selector).forEach((r) => r.classList.remove('active'));
    const match = container.querySelector(`${selector}[data-val="${idx}"]`);
    if (match) { match.classList.add('active'); }
}

function _toggleBox(id, val) {
    const box = document.getElementById(id);
    if (box) { box.classList.toggle('active', val > 0.5); }
}

function _setSelect(id, val, scale) {
    const sel = document.getElementById(id);
    if (sel) { sel.value = Math.round(val * scale); }
}

function _updateParamSlider(container, paramId, val) {
    _updateSliderHandle(container.querySelector('[data-param="' + paramId + '"] .v-slider'), val);
}

/**
 * Handle a real-time parameter change from the bridge and update the panel UI.
 * @param {string} paramId - The parameter identifier (e.g., 'lfo1_rate')
 * @param {number} val - Normalized value (0..1)
 */
window._handlePanelParamChange = function(paramId, val) {
    const state = window.panelEditState;
    const container = document.getElementById('panel-dynamic-controls');
    const mode = state.currentPanelMode;

    const delegates = {
        LFO: '_handleLfoParamChange',
        VCA: '_handleVcaParamChange',
        ENV: '_handleEnvParamChange',
        HPF: '_handleHpfParamChange',
        VCF: '_handleVcfParamChange',
        OSC: '_handleOscParamChange',
    };
    const delegateFn = delegates[mode];
    if (delegateFn) {
        if (typeof window[delegateFn] === 'function') { window[delegateFn](paramId, val, state); }
    } else if (mode === 'POLY') {
        if (paramId === 'voice_mode') { _setSelect('panel-poly-mode-select', val, 12.0); }
        else if (paramId === 'note_priority') {
            const activeIndex = Math.round(val * 2.0);
            container.querySelectorAll('.priority-led-row').forEach((row) => {
                row.classList.toggle('active', parseInt(row.getAttribute('data-val'), 10) === activeIndex);
            });
        } else if (paramId === 'trigger_mode') {
            const activeIndex = Math.round(val * 3.0);
            container.querySelectorAll('.trigger-led-row').forEach((row) => {
                row.classList.toggle('active', parseInt(row.getAttribute('data-val'), 10) === activeIndex);
            });
        } else if (['unison_detune', 'voice_drift', 'param_drift', 'drift_rate'].includes(paramId)) {
            _updateParamSlider(container, paramId, val);
        }
    } else if (mode === 'PORTA') {
        if (paramId === 'porta_mode') { _setLedActive(container, '.porta-mode-led-row', Math.round(val * 9.0)); }
        else if (paramId === 'note_priority') { _setLedActive(container, '.note-priority-led-row', Math.round(val * 2.0)); }
        else if (paramId === 'trigger_mode') { _setLedActive(container, '.trigger-mode-led-row', Math.round(val * 3.0)); }
        else { _updateParamSlider(container, paramId, val); }
    } else if (mode === 'CHORD' || mode === 'POLY_CHORD') {
        if (mode === 'CHORD' && paramId === 'chord_enable') { _toggleBox('panel-chord-enable-box', val); }
        if (mode === 'POLY_CHORD' && paramId === 'poly_chord_enable') { _toggleBox('panel-poly-chord-enable-box', val); }
        if (paramId === 'chord_key') { _setLedActive(container, '.chord-key-led-row', Math.round(val * 11.0)); }
        if (paramId === 'chord_type') { _setLedActive(container, '.chord-type-led-row', Math.round(val * 11.0)); }
    } else if (mode === 'SEQ') {
        if (paramId === 'seq_enable') { _toggleBox('panel-seq-enable-box', val); }
        else if (paramId === 'seq_clock') { _setSelect('panel-seq-clock-select', val, 15.0); }
        else if (paramId === 'seq_length') {
            _setSelect('panel-seq-length-select', val, 31.0);
            const sc = document.getElementById('panel-seq-steps-container');
            if (sc) {
                for (let si3 = 0; si3 < 32; si3++) {
                    const w = sc.children[si3];
                    if (w && typeof w._updateStepVisual === 'function') { w._updateStepVisual(si3); }
                }
            }
        } else if (paramId === 'seq_key_loop') { _setSelect('panel-seq-keyloop-select', val, 2.0); }
        else if (paramId && paramId.startsWith('seq_step_')) {
            const idx = parseInt(paramId.split('_')[2], 10) - 1;
            if (idx >= 0 && idx < 32) {
                const rawByte = Math.round(val * 255);
                const wraps = document.getElementById('panel-seq-steps-container');
                if (wraps && window._panelSeqValues && window._panelSeqRaw) {
                    window._panelSeqRaw[idx] = rawByte;
                    window._panelSeqValues[idx] = rawByte === 0 ? 0 : rawByte - 128;
                    if (typeof window._updatePanelStepVisual === 'function') { window._updatePanelStepVisual(idx); }
                }
            }
        } else if (paramId === 'seq_swing' || paramId === 'seq_slew_rate') {
            _updateParamSlider(container, paramId, val);
        }
    } else if (mode === 'ARP') {
        const arpBoxes = { arp_enable: 'panel-arp-enable-box', arp_hold: 'panel-arp-hold-box', arp_key_sync: 'panel-arp-keysync-box' };
        const arpSelects = {
            arp_clock_divider: ['panel-arp-clock-select', 12.0],
            arp_velocity_gate: ['panel-arp-velgate-select', 2.0],
            arp_mode: ['panel-arp-mode-select', 10.0],
            arp_octave: ['panel-arp-octave-select', 3.0],
            arp_pattern: ['panel-arp-pattern-select', 64.0],
        };
        if (arpBoxes[paramId]) { _toggleBox(arpBoxes[paramId], val); }
        else if (arpSelects[paramId]) { _setSelect(arpSelects[paramId][0], val, arpSelects[paramId][1]); }
        else if (paramId === 'arp_swing' || paramId === 'arp_rate' || paramId === 'arp_gate_time') {
            _updateParamSlider(container, paramId, val);
        }
    }

    if (typeof window.drawPanelGraphic === 'function') { window.drawPanelGraphic(); }
};
