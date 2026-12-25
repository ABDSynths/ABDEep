/**
 * @purpose FX modal setup: open/close, slot selection, faceplate buttons.
 * Extracted from effects_controls.js (B9d).
 */

export function initEffectsModal() {
    const backdrop = document.getElementById('fx-modal-backdrop');
    const fxBtn = document.getElementById('programmer-fx-btn');
    const closeBtn = document.getElementById('fx-modal-close-btn');

    if (!fxBtn || !backdrop || !closeBtn) { return; }

    // Modal open
    fxBtn.addEventListener('click', (e) => {
        e.preventDefault();
        backdrop.style.display = 'flex';
        if (typeof window.refreshFxTypeOptions === 'function') { window.refreshFxTypeOptions(); }
        if (typeof window.syncFxModalUI === 'function') { window.syncFxModalUI(); }
        if (typeof window.updateFxRoutingDiagram === 'function') { window.updateFxRoutingDiagram(); }
    });

    // Modal close
    closeBtn.addEventListener('click', () => {
        backdrop.style.display = 'none';
    });

    // Click outside to close
    backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) { backdrop.style.display = 'none'; }
    });

    // Slot column selection
    for (let i = 1; i <= 4; i++) {
        const slotCol = document.getElementById(`fx-slot-${i}`);
        if (slotCol) {
            slotCol.addEventListener('click', (e) => {
                if (e.target.tagName === 'SELECT') { return; }
                document.querySelectorAll('.fx-slot-column').forEach(c => c.style.borderColor = 'var(--bg-hover)');
                slotCol.style.borderColor = 'var(--brand-accent)';
                window._selectedFxSlot = i;
                if (typeof window.renderActiveEffectParams === 'function') { window.renderActiveEffectParams(); }
            });
        }
    }

    // Faceplate modal button and card handlers
    document.querySelectorAll('.fx-edit-faceplate-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            if (btn.disabled || btn.classList.contains('is-disabled')) { return; }
            const slot = parseInt(btn.getAttribute('data-slot'), 10);
            if (typeof window.openFxFaceplateModal === 'function') { window.openFxFaceplateModal(slot); }
        });
    });

    document.querySelectorAll('.fx-slot-art-card').forEach(card => {
        card.addEventListener('click', (e) => {
            if (card.classList.contains('is-bypassed')) { return; }
            const slot = parseInt(card.getAttribute('data-slot'), 10);
            if (typeof window.openFxFaceplateModal === 'function') { window.openFxFaceplateModal(slot); }
        });
    });
}
