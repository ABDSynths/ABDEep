/* --- ABDEEP MODULATION MATRIX MANAGEMENT ---
   Gestor interactivo de 8/32 slots de la matriz de modulación (Mod Matrix)
   Depends on: modmatrix_data.js, modmatrix_controls.js (loaded first)
   UI sync: modmatrix_sync.js (loaded after)
*/

document.addEventListener('DOMContentLoaded', () => {
    initModMatrix();
});

function initModMatrix() {
    if (typeof window !== 'undefined') {
        window.appMode = window.appMode || localStorage.getItem('abd-eep-app-mode') || 'advanced';
    }

    const modmatrixBtn = document.getElementById('programmer-mod-matrix-btn');
    const backdrop = document.getElementById('modmatrix-modal-backdrop');
    const closeBtn = document.getElementById('modmatrix-close-btn');
    const gridContainer = document.querySelector('.modmatrix-grid');
    const blockTabsContainer = document.getElementById('mod-block-tabs');
    const compactBtn = document.getElementById('mod-compact-btn');

    if (!modmatrixBtn || !backdrop || !closeBtn || !gridContainer) {return;}

    const dropdownList = document.createElement('div');
    dropdownList.className = 'modmatrix-dropdown-list';
    document.body.appendChild(dropdownList);

    document.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('.modmatrix-selector-btn') && !e.target.closest('.modmatrix-dropdown-list')) {
            dropdownList.style.display = 'none';
        }
    });

    const toggleBtns = document.querySelectorAll('.modmatrix-toggle-btn');
    const modCanvas = document.querySelector('.modmatrix-canvas');
    const modMatrixCanvas = modCanvas && window.ModMatrixCanvas ? new window.ModMatrixCanvas(modCanvas) : null;

    window._modMatrixCanvasForSync = modMatrixCanvas;

    if (modMatrixCanvas) {
        modMatrixCanvas.setCallbacks(function(slot, mx, _my) {
            const srcBtn = document.getElementById('mod-src-btn-' + (slot + 1));
            const destBtn = document.getElementById('mod-dest-btn-' + (slot + 1));
            const cx = modCanvas.width / 2;
            if (mx < cx) { if (srcBtn) {srcBtn.click();} }
            else { if (destBtn) {destBtn.click();} }
        });
        setTimeout(function() { modMatrixCanvas.resize(); }, 50);
    }

    toggleBtns.forEach(function(btn) {
        btn.addEventListener('click', function() {
            const view = btn.getAttribute('data-view');
            toggleBtns.forEach(function(b) { b.classList.remove('active'); b.style.borderColor = 'var(--border)'; });
            btn.classList.add('active'); btn.style.borderColor = 'var(--accent-blue)';
            if (view === 'graph') {
                document.querySelector('.modmatrix-grid').style.display = 'none';
                if (blockTabsContainer) { blockTabsContainer.style.display = 'none'; }
                modCanvas.style.display = 'block';
                if (modMatrixCanvas) { modMatrixCanvas.resize(); modMatrixCanvas.syncFromCache(getBridge() ? getBridge().parameterCache : {}); }
            } else {
                document.querySelector('.modmatrix-grid').style.display = 'grid';
                if (blockTabsContainer && window.appMode !== 'standard') { blockTabsContainer.style.display = 'flex'; }
                modCanvas.style.display = 'none';
            }
        });
    });

    const totalSlots = 32;
    gridContainer.innerHTML = window._buildModMatrixSlotsHtml(totalSlots);

    function _updateBlockVisibility(activeBlock) {
        const isAdvanced = (window.appMode !== 'standard');
        if (blockTabsContainer) {
            blockTabsContainer.style.display = isAdvanced ? 'flex' : 'none';
        }
        const banner = document.getElementById('mod-block-banner');
        if (banner) {
            banner.style.display = isAdvanced ? 'flex' : 'none';
            const minSlot = (activeBlock - 1) * 8 + 1;
            const maxSlot = activeBlock * 8;
            const titleSpan = banner.querySelector('span');
            if (titleSpan) {
                const blkIcon = '<svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="8,1.5 14.5,8 8,14.5 1.5,8"/></svg>';
                titleSpan.innerHTML = `${blkIcon} <strong>BLOCK ${activeBlock}</strong> (SLOTS ${minSlot} TO ${maxSlot})`;
            }
        }
        gridContainer.querySelectorAll('.modmatrix-slot').forEach(slotEl => {
            const slotNum = parseInt(slotEl.dataset.slot, 10);
            if (!isAdvanced) {
                slotEl.style.display = slotNum <= 8 ? 'block' : 'none';
            } else {
                const minSlot = (activeBlock - 1) * 8 + 1;
                const maxSlot = activeBlock * 8;
                slotEl.style.display = (slotNum >= minSlot && slotNum <= maxSlot) ? 'block' : 'none';
            }
        });
    }

    let _currentBlock = 1;
    document.querySelectorAll('.mod-block-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            document.querySelectorAll('.mod-block-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            _currentBlock = parseInt(tab.dataset.block, 10);
            _updateBlockVisibility(_currentBlock);
        });
    });

    if (compactBtn) {
        compactBtn.addEventListener('click', () => {
            if (typeof window.compactModMatrix === 'function') {
                const activeCount = window.compactModMatrix(window.deepmindState || (getBridge() ? getBridge().parameterCache : {}));
                if (typeof window.syncModMatrixUIFromState === 'function') {
                    window.syncModMatrixUIFromState();
                }
                const lcdUpdate = window.lcdSafeUpdate || function() {};
                lcdUpdate(`MODMATRIX COMPACTED (${activeCount} ACTIVE)`);
            }
        });
    }

    modmatrixBtn.addEventListener('click', () => {
        backdrop.style.display = 'flex';
        _updateBlockVisibility(_currentBlock);
        if (typeof window.syncModMatrixUIFromState === 'function') {
            window.syncModMatrixUIFromState();
        }
    });

    closeBtn.addEventListener('click', () => {
        backdrop.style.display = 'none';
    });

    window._bindModMatrixSelectors(gridContainer, dropdownList);
    window._bindModMatrixDepthSliders(totalSlots);
}
