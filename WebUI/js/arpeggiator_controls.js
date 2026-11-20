/**
 * @purpose Arpeggiator Control Listeners — toggle boxes, selects, presets and reset button.
 * Extracted from arpeggiator.js for SRP separation (fader/bridge helpers in arpeggiator_controls_ui.js).
 */

/**
 * Inicializa los listeners de controles del modal del arpegiador.
 * @param {HTMLElement} backdrop - El backdrop del modal de arp
 * @param {object} stepEditor - Objeto retornado por createArpStepGrid(): { getSteps, setSteps, syncVisuals }
 * @param {object} callbacks - { onPresetRender(), getSelectedPreset(), setSelectedPreset(p) }
 */
window.initArpControls = function(backdrop, stepEditor, callbacks) {
    const arpBox = document.getElementById('modal-arp-enable-box');
    const holdBox = document.getElementById('modal-arp-hold-box');
    const keySyncBox = document.getElementById('modal-arp-keysync-box');
    const selectClock = document.getElementById('modal-arp-clock-select');
    const selectVelGate = document.getElementById('modal-arp-velgate-select');
    const selectMode = document.getElementById('modal-arp-mode-select');
    const selectOctave = document.getElementById('modal-arp-octave-select');
    // El selector de patrón ya estaba capturado, pero su listener solo mandaba el
    // número al bridge: nadie resolvia qué pasos había detrás del índice, así que
    // las 65 opciones no cambiaban lo que sonaba.
    const selectPattern = document.getElementById('modal-arp-pattern-select');
    const loadPresetBtn = document.getElementById('modal-arp-load-preset');
    const savePresetBtn = document.getElementById('modal-arp-save-preset');
    const resetBtn = document.getElementById('modal-arp-reset-btn');

    if (selectPattern) {
        selectPattern.addEventListener('change', function() {
            const patVal = parseInt(selectPattern.value, 10);
            const bridge = getBridge();
            if (bridge) { bridge.setParameter('arp_pattern', patVal / 64.0); }
            // Y se resuelve el patrón AHORA: el bridge sabe qué hay detrás del índice
            // (los built-in y lo guardado por el usuario), y la rejilla se pone al día.
            if (bridge && typeof bridge.resolveArpPattern === 'function') {
                const steps = bridge.resolveArpPattern(patVal);
                if (steps) { stepEditor.setSteps(steps); }
                if (typeof callbacks.onPatternResolved === 'function') { callbacks.onPatternResolved(steps); }
            }
            const patName = patVal === 0 ? 'None' : (patVal <= 32 ? 'Preset ' + patVal : 'User ' + (patVal - 32));
            window._showArpLcdMessage('ARPEGGIATOR', 'PATTERN', patName, 'green');
        });
    }

    function bindToggleBox(el, paramId) {
        if (!el) { return; }
        el.addEventListener('click', function() {
            const active = el.classList.contains('active');
            if (getBridge()) { getBridge().setParameter(paramId, active ? 0.0 : 1.0); }
        });
    }
    bindToggleBox(arpBox, 'arp_enable');
    bindToggleBox(holdBox, 'arp_hold');
    bindToggleBox(keySyncBox, 'arp_key_sync');

    if (selectClock) {
        selectClock.addEventListener('change', function() {
            if (getBridge()) { getBridge().setParameter('arp_clock_divider', parseInt(selectClock.value, 10) / 12.0); }
            window._showArpSelectLcd('arp_clock', selectClock, ['1/2', '3/8', '1/3', '1/4', '3/16', '1/6', '1/8', '3/32', '1/12', '1/16', '1/24', '1/32', '1/48'], 'yellow');
        });
    }
    if (selectVelGate) {
        selectVelGate.addEventListener('change', function() {
            if (getBridge()) { getBridge().setParameter('arp_velocity_gate', parseInt(selectVelGate.value, 10) / 2.0); }
            window._showArpSelectLcd('arp_velgate', selectVelGate, ['Gate', 'Velocity', 'Seq'], 'teal');
        });
    }
    if (selectMode) {
        selectMode.addEventListener('change', function() {
            if (getBridge()) { getBridge().setParameter('arp_mode', parseInt(selectMode.value, 10) / 10.0); }
            const modeNames = ['UP', 'DOWN', 'UP-DOWN', 'UP-INV', 'DOWN-INV', 'UP-DN-INV', 'UP-ALT', 'DOWN-ALT', 'RANDOM', 'AS-PLAYED'];
            const modeIdx = parseInt(selectMode.value, 10);
            const lcd = document.getElementById('lcd-text');
            if (lcd) {
                lcd.innerHTML = '<span class="lcd-label">ARPEGGIATOR</span><br><strong class="text-accent">MODE: <span class="arp-preset-name">' + modeNames[modeIdx] + '</span></strong>';
                if (typeof window.setLcdParamDisplayTimer === 'function') { window.setLcdParamDisplayTimer(lcd); }
            }
        });
    }
    if (selectOctave) {
        selectOctave.addEventListener('change', function() {
            if (getBridge()) { getBridge().setParameter('arp_octave', parseInt(selectOctave.value, 10) / 3.0); }
            window._showArpLcdMessage('ARPEGGIATOR', 'OCTAVE RANGE', (parseInt(selectOctave.value, 10) + 1).toString(), 'cyan');
        });
    }

    if (typeof window._bindArpFaders === 'function') {
        window._bindArpFaders(backdrop);
    }

    if (loadPresetBtn) {
        loadPresetBtn.addEventListener('click', function() {
            const selected = (typeof callbacks.getSelectedPreset === 'function') ? callbacks.getSelectedPreset() : null;
            if (!selected) { return; }
            stepEditor.setSteps(selected.steps);
            // Cargar un patrón lo pone a sonar: antes lo dibujaba en la rejilla
            // y el motor seguía con lo que tuviera. Se pone por los dos
            // caminos —el bridge directo y el callback— para que funcione
            // aunque quien inicialice no pase el callback.
            const bridge = getBridge();
            if (bridge && typeof bridge.setArpPattern === 'function') {
                bridge.setArpPattern(selected.steps);
            }
            if (typeof callbacks.onPatternResolved === 'function') {
                callbacks.onPatternResolved(selected.steps);
            }
        });
    }

    if (savePresetBtn) {
        savePresetBtn.addEventListener('click', function() {
            if (window.currentActiveBank && window.currentActiveBank.startsWith('Factory Bank')) {
                alert('Cannot save arpeggiator patterns on factory patches. Please copy this patch to a User Bank first.');
                return;
            }
            const name = prompt('Enter a name for the new arpeggiator pattern preset:');
            if (name && name.trim()) {
                const result = window.saveArpPreset(name, stepEditor.getSteps());
                if (result && result.success && typeof callbacks.onPresetRender === 'function') {
                    callbacks.onPresetRender();
                }
            }
        });
    }

    if (resetBtn) {
        resetBtn.addEventListener('click', function() {
            const bridge = getBridge();
            if (!bridge || !bridge._arpEngine) { return; }
            window._arpResetCount = (window._arpResetCount || 0) + 1;
            bridge._arpEngine.stop();
            bridge._arpEngine.stepIndex = 0;
            bridge._arpEngine.heldNotes = [];
            bridge._arpEngine.currentDirection = 1;
            bridge._arpActiveNotes = [];
            window._showArpEnableFeedback();
            window._flashArpResetBtn(this);
        });
    }

    if (typeof window._bindArpBridgeSync === 'function') {
        window._bindArpBridgeSync(backdrop, {
            arpBox, holdBox, keySyncBox, selectClock, selectVelGate, selectMode, selectOctave, selectPattern
        });
    }
};
