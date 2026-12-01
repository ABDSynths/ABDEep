/**
 * @purpose Manages saving current patch modifications and rendering the interactive "Save As" selection slots.
 * @purpose_en Patch persistence and Save As modal manager.
 */

window.initEditPersistence = function() {
    function _writePatchNameBytes(patch) {
        if (!patch || !patch.unpackedBytes) { return; }
        for (let k = 0; k < 16; k++) {
            patch.unpackedBytes[223 + k] = k < patch.name.length ? patch.name.charCodeAt(k) : 0x20;
        }
    }

    function _captureExtendedParams(patch) {
        const b = getBridge();
        if (!patch || !b) { return; }
        if (b.parameterCache && typeof b.parameterCache === 'object') {
            patch.params = { ...b.parameterCache };
        }
        const opMode = typeof b.getMode === 'function' ? b.getMode() : null;
        patch.model = (window.ModelCapabilities && opMode)
            ? window.ModelCapabilities.resolveModel(opMode)
            : (window.appMode === 'standard' ? 'dm12_hardware' : 'abyssmind_pro');
    }

    const menuSave = document.getElementById('menu-save');
    if (menuSave) {
        menuSave.addEventListener('click', () => {
            const activeBank = window.loadedBanks[window.currentActiveBank];
            if (!activeBank || window.currentActivePatchIndex === -1) {
                alert('Por favor, selecciona un preset de la librería local del Bank Manager para guardar.');
                return;
            }
            const factoryBanks = window.FACTORY_BANKS_LIST || [
                'Factory Bank A', 'Factory Bank B', 'Factory Bank C', 'Factory Bank D',
                'Factory Bank E', 'Factory Bank F', 'Factory Bank G', 'Factory Bank H'
            ];
            if (factoryBanks.includes(window.currentActiveBank)) {
                alert("No puedes modificar los bancos de fábrica. Usa 'Save Patch As' para guardarlo en un banco de usuario.");
                return;
            }

            const patch = activeBank[window.currentActivePatchIndex];
            if (patch && getBridge()) {
                if (typeof window.updateUnpackedBytesFromCache === 'function') {
                    window.updateUnpackedBytesFromCache(patch.unpackedBytes);
                }
                _captureExtendedParams(patch);
                _writePatchNameBytes(patch);
                if (typeof updateSysExMonitor === 'function') { updateSysExMonitor(patch.unpackedBytes); }
                if (typeof window._saveUserBanksToStorage === 'function') { window._saveUserBanksToStorage(); }

                const lcdText = document.getElementById('lcd-text');
                if (lcdText) {
                    // Fase 3 (§4.1): patch.name y bank name son datos externos → escapar
                    const html = `<span class="lcd-label">SAVED</span><br><strong style="color:var(--accent-green);">${escapeHtml(patch.name).toUpperCase()}</strong><br><span style="font-size:9px; color:var(--text-dim);">${escapeHtml(window.currentActiveBank)} › Slot ${window.currentActivePatchIndex + 1}</span>`;
                    window.lcdSafeUpdate(lcdText, html);
                }
                if (typeof window.renderPatchesForBank === 'function') { window.renderPatchesForBank(window.currentActiveBank); }
            }
        });
    }

    const menuSaveAs = document.getElementById('menu-save-as');
    const saveAsModal = document.getElementById('saveas-modal-backdrop');
    const saveAsCloseBtn = document.getElementById('saveas-close-btn');
    const saveAsCancelBtn = document.getElementById('saveas-btn-cancel');
    const saveAsConfirmBtn = document.getElementById('saveas-btn-confirm');

    let saveAsSelectedBank = '';
    let saveAsSelectedSlotIdx = -1;

    if (!menuSaveAs || !saveAsModal) { return; }

    function renderSaveAsBanks() {
        const listContainer = document.getElementById('saveas-banks-list');
        if (!listContainer) { return; }
        listContainer.innerHTML = '';

        Object.keys(window.loadedBanks).forEach((bankName) => {
            const isFactory = bankName.startsWith('Factory Bank');
            const item = document.createElement('div');
            item.className = 'saveas-bank-item' + (isFactory ? ' is-factory' : ' is-user');

            if (isFactory) {
                // Fase 3 (§4.1): bankName puede venir del rename de usuario → escapar
                item.innerHTML = `<span>${escapeHtml(bankName)}</span><span class="saveas-lock-badge">Lock</span>`;
            } else {
                if (bankName === saveAsSelectedBank) { item.classList.add('is-selected'); }
                item.innerText = bankName;
                item.addEventListener('click', () => {
                    saveAsSelectedBank = bankName;
                    renderSaveAsBanks();
                    renderSaveAsSlots();
                });
            }
            listContainer.appendChild(item);
        });
    }

    function renderSaveAsSlots() {
        const gridContainer = document.getElementById('saveas-slots-grid');
        if (!gridContainer) { return; }
        gridContainer.innerHTML = '';

        const patches = window.loadedBanks[saveAsSelectedBank] || [];
        for (let i = 0; i < 128; i++) {
            const patch = patches[i] || { name: `[Empty Slot ${i + 1}]` };
            const isSelected = i === saveAsSelectedSlotIdx;
            const isEmpty = patch.name.startsWith('INIT PATCH') || patch.name.startsWith('[Empty');

            const item = document.createElement('div');
            item.className = 'saveas-slot-item';
            if (isSelected) { item.classList.add('is-selected'); }
            else if (isEmpty) { item.classList.add('is-empty'); }
            else { item.classList.add('is-occupied'); }
            item.innerText = `${(i + 1).toString().padStart(3, '0')}: ${patch.name}`;

            item.addEventListener('click', () => {
                saveAsSelectedSlotIdx = i;
                renderSaveAsSlots();
            });
            gridContainer.appendChild(item);
        }
    }

    menuSaveAs.addEventListener('click', () => {
        saveAsModal.style.display = 'flex';
        const userBanks = Object.keys(window.loadedBanks).filter((b) => !b.startsWith('Factory Bank'));
        saveAsSelectedBank = userBanks.includes(window.currentActiveBank) ? window.currentActiveBank : (userBanks[0] || '');
        saveAsSelectedSlotIdx = window.currentActivePatchIndex >= 0 ? window.currentActivePatchIndex : 0;

        const activeBank = window.loadedBanks[window.currentActiveBank];
        const activeName = (activeBank && activeBank[window.currentActivePatchIndex]) ? activeBank[window.currentActivePatchIndex].name : 'My Custom Patch';
        document.getElementById('saveas-preset-name').value = activeName;
        renderSaveAsBanks();
        renderSaveAsSlots();
    });

    const closeSaveAs = () => { saveAsModal.style.display = 'none'; };
    if (saveAsCloseBtn) { saveAsCloseBtn.addEventListener('click', closeSaveAs); }
    if (saveAsCancelBtn) { saveAsCancelBtn.addEventListener('click', closeSaveAs); }
    saveAsModal.addEventListener('click', (e) => {
        if (e.target === saveAsModal) { closeSaveAs(); }
    });

    if (saveAsConfirmBtn) {
        saveAsConfirmBtn.addEventListener('click', () => {
            if (!saveAsSelectedBank) { alert('Por favor, selecciona un banco de usuario válido.'); return; }
            if (saveAsSelectedSlotIdx < 0 || saveAsSelectedSlotIdx >= 128) { alert('Por favor, selecciona un slot de destino.'); return; }

            const newName = document.getElementById('saveas-preset-name').value.trim();
            if (!newName) { alert('Por favor, escribe un nombre para el preset.'); return; }

            const bank = window.loadedBanks[saveAsSelectedBank];
            const targetPatch = bank && bank[saveAsSelectedSlotIdx];
            if (!targetPatch) { alert('Error: el slot seleccionado no existe.'); return; }

            const isOccupied = !targetPatch.name.startsWith('INIT PATCH') && !targetPatch.name.startsWith('[Empty');
            if (isOccupied && !confirm(`¿Estás seguro de que deseas sobrescribir el preset existente "${targetPatch.name}" en el Slot ${saveAsSelectedSlotIdx + 1}?`)) {
                return;
            }

            targetPatch.name = newName;
            _writePatchNameBytes(targetPatch);
            if (typeof window.updateUnpackedBytesFromCache === 'function') { window.updateUnpackedBytesFromCache(targetPatch.unpackedBytes); }
            _captureExtendedParams(targetPatch);
            if (typeof updateSysExMonitor === 'function') { updateSysExMonitor(targetPatch.unpackedBytes); }

            window.currentActiveBank = saveAsSelectedBank;
            window.currentActivePatchIndex = saveAsSelectedSlotIdx;

            const localSelect = document.getElementById('local-bank-select');
            if (localSelect) { localSelect.value = saveAsSelectedBank; }
            if (typeof window.renderPatchesForBank === 'function') { window.renderPatchesForBank(saveAsSelectedBank); }
            if (window.triggerMidiDump) { window.triggerMidiDump(targetPatch); }
            if (typeof window._saveUserBanksToStorage === 'function') { window._saveUserBanksToStorage(); }

            const lcdText = document.getElementById('lcd-text');
            if (lcdText) {
                // Fase 3 (§4.1): newName y bank name son datos de usuario → escapar
                const html = `<span class="lcd-label">SAVED AS</span><br><strong style="color:var(--accent-green);">${escapeHtml(newName).toUpperCase()}</strong><br><span style="font-size:9px; color:var(--text-dim);">${escapeHtml(saveAsSelectedBank)} › Slot ${saveAsSelectedSlotIdx + 1}</span>`;
                window.lcdSafeUpdate(lcdText, html);
            }
            closeSaveAs();
        });
    }
};
