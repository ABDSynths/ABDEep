/**
 * @purpose Arpeggiator Control UI Helpers — LCD display, fader listeners, bridge sync, reset flash.
 * Extracted from arpeggiator_controls.js for SRP separation.
 */

/* global lcdSafeUpdate, setLcdParamDisplayTimer */

/**
 * Shows a select/dropdown value on the LCD with color-coded label.
 */
window._showArpSelectLcd = function(type, selectEl, names, colorClass) {
    const idx = parseInt(selectEl.value);
    const name = names[idx] || '';
    const label = type === 'arp_clock' ? 'CLOCK' : (type === 'arp_velgate' ? 'VEL GATE' : 'MODE');
    const lcd = document.getElementById('lcd-text');
    if (lcd) {
        lcd.innerHTML = '<span class="lcd-label">ARPEGGIATOR</span><br><strong class="text-accent">' + label + ': <span class="lcd-color-' + colorClass + '">' + name + '</span></strong>';
        if (typeof window.setLcdParamDisplayTimer === 'function') { window.setLcdParamDisplayTimer(lcd); }
    }
};

/**
 * Shows a generic LCD message with header, label, value and color class.
 */
window._showArpLcdMessage = function(header, label, value, colorClass) {
    const lcd = document.getElementById('lcd-text');
    if (lcd) {
        lcd.innerHTML = '<span class="lcd-label">' + header + '</span><br><strong class="text-accent">' + label + ': <span class="lcd-color-' + colorClass + '">' + value + '</span></strong>';
        if (typeof window.setLcdParamDisplayTimer === 'function') { window.setLcdParamDisplayTimer(lcd); }
    }
};

/**
 * Shows arpeggiator enable feedback on the LCD (held notes count, step info).
 */
window._showArpEnableFeedback = function() {
    window._arpLastResetTime = Date.now();
    window._arpResetCount = (window._arpResetCount || 0) + 1;
    const engine = getBridge()._arpEngine;
    if (!engine) { return; }
    const heldNotes = engine.heldNotes.length;
    const stepIdx = engine.stepIndex;
    const bar = window._genFillBar(Math.round((heldNotes / 12) * 18), 18);
    const lcdText = document.getElementById('lcd-text');
    if (lcdText) {
        const html = window._genLcdBarHtml('arp', {
            header: 'ARPEGGIATOR RESET #' + window._arpResetCount,
            stepInfo: 'Step ' + stepIdx + ' \u00B7 ' + heldNotes + ' notes held',
            bar: bar
        });
        window.lcdSafeUpdate(lcdText, html, 'arp_enable');
    }
};

/**
 * Flashes the reset button with danger color feedback, then fades back.
 */
window._flashArpResetBtn = function(btn) {
    btn.style.transition = 'background 60ms ease-out, box-shadow 60ms ease-out';
    btn.style.background = 'color-mix(in srgb, var(--color-danger) 70%, transparent)';
    btn.style.boxShadow = '0 0 16px var(--color-danger)';
    btn.style.borderColor = 'var(--color-danger)';
    btn.style.color = 'var(--color-danger)';
    setTimeout(function() {
        btn.style.transition = 'background 300ms ease-out, box-shadow 300ms ease-out, border-color 300ms ease-out, color 300ms ease-out';
        btn.style.background = '';
        btn.style.boxShadow = '';
        btn.style.borderColor = '';
        btn.style.color = '';
        setTimeout(function() { btn.style.transition = ''; }, 320);
    }, 60);
};

/**
 * Binds vertical fader/slider drag listeners inside the arpeggiator modal backdrop.
 */
window._bindArpFaders = function(backdrop) {
    backdrop.querySelectorAll('.v-slider').forEach(function(slider) {
        const ctrlUnit = slider.closest('[data-param]');
        if (!ctrlUnit) { return; }
        const paramId = ctrlUnit.getAttribute('data-param');
        const handle = slider.querySelector('.handle');
        let isDragging = false;

        function updateSliderPos(clientY) {
            const rect = slider.getBoundingClientRect();
            const handleHeight = 16;
            const limit = rect.height - handleHeight;
            let y = clientY - rect.top - (handleHeight / 2);
            y = Math.max(0, Math.min(limit, y));
            handle.style.top = y + 'px';
            if (getBridge()) {
                getBridge().setParameter(paramId, 1.0 - (y / limit));
            }
        }
        function onSliderMove(e) {
            if (isDragging) { updateSliderPos(e.clientY); }
        }
        function onSliderEnd() {
            isDragging = false;
            window.removeEventListener('mousemove', onSliderMove);
            window.removeEventListener('mouseup', onSliderEnd);
        }

        slider.addEventListener('mousedown', function(e) {
            isDragging = true;
            updateSliderPos(e.clientY);
            e.preventDefault();
            window.addEventListener('mousemove', onSliderMove);
            window.addEventListener('mouseup', onSliderEnd);
        });
    });
};

/**
 * Synchronizes bridge parameter updates to arpeggiator modal controls.
 */
window._bindArpBridgeSync = function(backdrop, els) {
    const bridge = getBridge();
    if (!bridge) { return; }
    const selectScales = {
        arp_clock_divider: [els.selectClock, 12.0],
        arp_velocity_gate: [els.selectVelGate, 2.0],
        arp_mode: [els.selectMode, 10.0],
        arp_octave: [els.selectOctave, 3.0],
        arp_pattern: [els.selectPattern, 64.0],
    };
    bridge.onParameterChanged(function(paramId, val) {
        if (backdrop.style.display === 'none') { return; }
        if (paramId === 'arp_enable' && els.arpBox) {
            els.arpBox.classList.toggle('active', val > 0.5);
            if (val > 0.5 && bridge._arpEngine) { window._showArpEnableFeedback(); }
        }
        if (paramId === 'arp_hold' && els.holdBox) { els.holdBox.classList.toggle('active', val > 0.5); }
        if (paramId === 'arp_key_sync' && els.keySyncBox) { els.keySyncBox.classList.toggle('active', val > 0.5); }

        const selMeta = selectScales[paramId];
        if (selMeta && selMeta[0]) { selMeta[0].value = Math.round(val * selMeta[1]); }

        if (paramId === 'arp_swing' || paramId === 'arp_rate' || paramId === 'arp_gate_time') {
            const sliderEl = backdrop.querySelector('[data-param="' + paramId + '"] .v-slider');
            if (sliderEl) {
                const handle = sliderEl.querySelector('.handle');
                const rect = sliderEl.getBoundingClientRect();
                if (rect.height > 0 && handle) {
                    handle.style.top = ((1.0 - val) * (rect.height - 16)) + 'px';
                }
            }
        }
    });
};
