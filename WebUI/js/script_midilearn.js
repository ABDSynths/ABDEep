/**
 * @purpose MIDI Learn initialization for script.js.
 * Extracted from script_init.js (B9d).
 */

export function initMidiLearn() {
    const bridge = getBridge();
    if (!bridge) { return; }

    if (typeof bridge._loadMidiLearnMappings === 'function') {
        bridge._loadMidiLearnMappings();
    }

    const learnBtn = document.getElementById('programmer-midi-learn-btn');

    function toggleLearn() {
        if (!bridge) { return; }
        bridge.toggleMidiLearn();
    }

    document.addEventListener('click', function (e) {
        if (e.target.closest('#menu-midi-learn')) {
            e.preventDefault();
            if (typeof window.openSettingsModal === 'function') {
                window.openSettingsModal('midilearn');
            } else if (typeof openSettingsModal === 'function') {
                openSettingsModal('midilearn');
            } else {
                const settingsModal = document.getElementById('settings-modal-backdrop');
                if (settingsModal) {
                    settingsModal.style.display = 'flex';
                    settingsModal.classList.add('visible-flex');
                    if (typeof populateMidiPortsLists === 'function') { populateMidiPortsLists(); }
                    if (typeof _updateSettingsHardwareInfo === 'function') { _updateSettingsHardwareInfo(); }

                    const tabBtn = document.querySelector('.btn[data-tab="midilearn"]');
                    if (tabBtn) { tabBtn.click(); }
                }
            }
        }
    });

    if (learnBtn) {
        learnBtn.classList.add('midi-learn-btn');
        learnBtn.addEventListener('click', toggleLearn);
    }

    function updateButtonStyle(active, _targetParam) {
        if (!learnBtn) { return; }
        learnBtn.classList.toggle('is-active', active);
        learnBtn.textContent = active ? 'LEARN ON' : 'MIDI LEARN';
    }

    if (typeof bridge.onMidiLearnChange === 'function') {
        bridge.onMidiLearnChange(function (active, targetParam) {
            updateButtonStyle(active, targetParam);
        });
    }

    updateButtonStyle(false, null);
}

export function initMidiLearnParamClick() {
    document.addEventListener('click', function (e) {
        const bridge = getBridge();
        if (!bridge || !bridge.midiLearnActive) { return; }

        const ctrlUnit = e.target.closest('[data-param]');
        if (!ctrlUnit) { return; }

        const paramId = ctrlUnit.getAttribute('data-param');
        if (!paramId) { return; }

        e.preventDefault();
        bridge.setMidiLearnTarget(paramId);
    }, true);
}
