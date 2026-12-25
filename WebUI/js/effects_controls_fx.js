/**
 * @purpose FX controls: type select change, routing, mode buttons, FX picker.
 * Extracted from effects_controls.js (B9d).
 */

export function initEffectsFX() {
    // FX type select change
    document.querySelectorAll('.fx-type-select').forEach(sel => {
        sel.addEventListener('change', () => {
            const slot = sel.getAttribute('data-slot');
            const val = parseInt(sel.value);
            const name = window.FX_TYPE_NAMES[val] || 'Bypass';
            const displayEl = document.getElementById(`fx${slot}-type-mini-display`);
            if (displayEl) { displayEl.innerText = name; }

            const pickerLbl = document.getElementById(`fx${slot}-picker-lbl`);
            if (pickerLbl) { pickerLbl.textContent = name; }

            const artImg = document.getElementById(`fx${slot}-art-img`);
            if (artImg && typeof window.getFxModelArtwork === 'function') {
                artImg.src = window.getFxModelArtwork(val);
            }

            const artCard = document.getElementById(`fx${slot}-art-card`);
            const artLed = document.getElementById(`fx${slot}-art-led`);
            const artStatus = document.getElementById(`fx${slot}-art-status`);
            const isBypassed = (val === 0);
            if (artCard) { artCard.classList.toggle('is-bypassed', isBypassed); }
            if (artLed) { artLed.classList.toggle('is-active', !isBypassed); }
            if (artStatus) { artStatus.textContent = isBypassed ? 'BYP' : 'ON'; }
            const faceplateBtn = document.querySelector(`.fx-edit-faceplate-btn[data-slot="${slot}"]`);
            if (faceplateBtn) {
                faceplateBtn.disabled = isBypassed;
                faceplateBtn.classList.toggle('is-disabled', isBypassed);
                if (isBypassed) {
                    faceplateBtn.setAttribute('disabled', 'disabled');
                    faceplateBtn.setAttribute('title', 'Efecto en Bypass (sin faceplate)');
                } else {
                    faceplateBtn.removeAttribute('disabled');
                    faceplateBtn.removeAttribute('title');
                }
            }

            if (getBridge()) {
                getBridge().setParameter(`fx${slot}_type`, val / 49.0);
            }
            if (typeof window.updateFxRoutingDiagram === 'function') { window.updateFxRoutingDiagram(); }
            if (typeof window.renderActiveEffectParams === 'function') { window.renderActiveEffectParams(); }
            if (typeof window.syncFxPresetDropdowns === 'function') { window.syncFxPresetDropdowns(); }
            if (typeof window._onFxTypeChanged === 'function') { window._onFxTypeChanged(); }
            if (window._faceplateModalInstance && typeof window._faceplateModalInstance.isOpen === 'function' && window._faceplateModalInstance.isOpen()) {
                if (window._faceplateModalInstance.activeSlotIdx === parseInt(slot, 10) - 1) {
                    if (isBypassed) {
                        window._faceplateModalInstance.close();
                    } else if (typeof window.openFxFaceplateModal === 'function') {
                        window.openFxFaceplateModal(slot);
                    }
                }
            }
        });
    });

    // FX 56-Model canonical popover picker trigger
    function triggerFxPicker(slot, anchorEl) {
        const sel = document.querySelector(`.fx-type-select[data-slot="${slot}"]`);
        const curVal = sel ? parseInt(sel.value, 10) : 0;
        if (typeof window.openFxPicker === 'function') {
            window.openFxPicker({
                slotIdx: parseInt(slot, 10) - 1,
                anchorEl: anchorEl || document.getElementById(`fx${slot}-type-mini-display`),
                titlePrefix: 'FX',
                activeId: curVal,
                onSelect: (algo) => {
                    let targetVal = Number(algo.eng ?? algo.fxId ?? 0);
                    if (window.FxEffectsContract && Array.isArray(window.FxEffectsContract.effects)) {
                        const found = window.FxEffectsContract.effects.find(e =>
                            e.id === targetVal ||
                            e.name.toLowerCase() === (algo.name || '').toLowerCase()
                        );
                        if (found) { targetVal = found.id; }
                    }
                    if (sel) {
                        sel.value = targetVal;
                        sel.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                }
            });
        }
    }

    document.querySelectorAll('.fx-type-mini-display').forEach(disp => {
        disp.addEventListener('click', (e) => {
            e.stopPropagation();
            triggerFxPicker(disp.getAttribute('data-slot'), disp);
        });
    });

    // Routing select
    const routingSelect = document.getElementById('fx-routing-select');
    if (routingSelect) {
        routingSelect.addEventListener('change', () => {
            const val = parseInt(routingSelect.value, 10);
            if (getBridge()) {
                getBridge().setParameter('fx_routing', val / 9.0);
            }
            if (typeof window.updateFxRoutingDiagram === 'function') {
                window.updateFxRoutingDiagram(val);
            }
        });
    }

    // Mode buttons (Insert / Send / Bypass)
    const modeIns = document.getElementById('fx-mode-ins-btn');
    const modeSend = document.getElementById('fx-mode-send-btn');
    const modeByp = document.getElementById('fx-mode-bypass-btn');
    const sendLevelArea = document.getElementById('fx-send-level-area');

    const setSendLevelVisibility = (modeVal) => {
        if (!sendLevelArea) { return; }
        sendLevelArea.style.display = (modeVal === 1) ? 'flex' : 'none';
    };

    if (modeIns && modeSend && modeByp) {
        modeIns.addEventListener('click', () => {
            modeIns.classList.add('active');
            [modeSend, modeByp].forEach(b => b.classList.remove('active'));
            setSendLevelVisibility(0);
            if (getBridge()) { getBridge().setParameter('fx_mode', 0.0); }
        });
        modeSend.addEventListener('click', () => {
            modeSend.classList.add('active');
            [modeIns, modeByp].forEach(b => b.classList.remove('active'));
            setSendLevelVisibility(1);
            if (getBridge()) { getBridge().setParameter('fx_mode', 0.5); }
        });
        modeByp.addEventListener('click', () => {
            modeByp.classList.add('active');
            [modeIns, modeSend].forEach(b => b.classList.remove('active'));
            setSendLevelVisibility(2);
            if (getBridge()) { getBridge().setParameter('fx_mode', 1.0); }
        });
    }
}
