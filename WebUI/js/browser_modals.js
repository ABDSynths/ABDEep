/**
 * @purpose Menús contextuales de patches, modal de renombrar y selector de categoría.
 * Templates HTML extraídas a browser_modals_templates.js.
 * Extraído de browser.js como parte de la modularización.
 */

function _createContextMenuItem(text, callback) {
    const wrapper = document.createElement('div');
    wrapper.innerHTML = window._buildCtxMenuItemHtml(text);
    const item = wrapper.firstElementChild;
    item.addEventListener('click', callback);
    return item;
}

function _patchFilePrefix(idx, name) {
    return (idx + 1).toString().padStart(3, '0') + '_' + name.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function _persistBrowserEdit() {
    window.renderPatchesForBank(window.currentActiveBank);
    if (typeof window._saveUserBanksToStorage === 'function') {
        window._saveUserBanksToStorage();
    }
}

function _applyPatchCategory(patch, categoryName) {
    if (!patch.meta) { patch.meta = window.createDefaultMeta(); }
    patch.meta.category = categoryName === 'None' ? '' : categoryName;
    _persistBrowserEdit();
}

// ── Context Menu ──
function showPatchContextMenu(e, bankName, idx, source) {
    const oldMenu = document.querySelector('.patch-context-menu');
    if (oldMenu) { oldMenu.remove(); }

    const patch = (source === 'hw')
        ? (window.hardwareBanks[bankName] ? window.hardwareBanks[bankName][idx] : null)
        : (window.loadedBanks[bankName] ? window.loadedBanks[bankName][idx] : null);
    if (!patch) { return; }

    // Usar template para contenedor + título (event wiring se hace por separado)
    const wrapper = document.createElement('div');
    wrapper.innerHTML = window._buildCtxMenuHtml(patch.name, e.clientX, e.clientY);
    const menu = wrapper.firstElementChild;

    const addItem = (label, fn) => menu.appendChild(_createContextMenuItem(label, () => { fn(); menu.remove(); }));
    const analysis = (typeof window.inspectPatchAdvancedFeatures === 'function') ? window.inspectPatchAdvancedFeatures(patch) : { isAdvanced: false };

    if (analysis.isAdvanced) {
        const proWrapper = document.createElement('div');
        proWrapper.innerHTML = window._buildProNoticeHtml();
        menu.appendChild(proWrapper.firstElementChild);

        addItem('Export .json (AbyssMind Pro)', () => {
            if (typeof window.exportSinglePatchJson === 'function') {
                window.exportSinglePatchJson(patch, _patchFilePrefix(idx, patch.name) + '.abyss.json');
            }
        });
        addItem('Convert & Export .syx (Classic DM12)', () => {
            if (typeof window.convertPatchToClassicDM12 === 'function' && typeof window.exportSinglePatch === 'function') {
                window.exportSinglePatch(window.convertPatchToClassicDM12(patch), _patchFilePrefix(idx, patch.name) + '_classic.syx', false);
            }
        });
    } else {
        addItem('Export .syx (Classic DM12)', () => {
            if (typeof window.exportSinglePatch === 'function') {
                window.exportSinglePatch(patch, _patchFilePrefix(idx, patch.name) + '.syx', false);
            }
        });
    }

    if (source === 'hw') {
        addItem('Load to Editor', () => {
            if (typeof window.triggerMidiDump === 'function') { window.triggerMidiDump(patch); }
        });
    }

    if (source === 'local' && !window.FACTORY_BANKS_LIST.includes(bankName)) {
        addItem('Paste SysEx from Clipboard', () => {
            if (typeof window.pasteSysexFromClipboard === 'function') { window.pasteSysexFromClipboard(bankName, idx); }
        });
        addItem('Rename...', () => {
            showRenameModal(patch, (newName) => {
                patch.name = newName;
                if (!patch.unpackedBytes) { patch.unpackedBytes = new Uint8Array(242); }
                for (let k = 0; k < 16; k++) {
                    patch.unpackedBytes[223 + k] = k < patch.name.length ? patch.name.charCodeAt(k) : 0x20;
                }
                _persistBrowserEdit();
            });
        });
        addItem('Set Category \u25B8', () => showCategoryPicker(patch, bankName, idx));

        const isFav = patch.meta && patch.meta.favorite;
        addItem(isFav ? 'Unfavorite' : 'Favorite', () => {
            if (!patch.meta) { patch.meta = window.createDefaultMeta(); }
            patch.meta.favorite = !patch.meta.favorite;
            _persistBrowserEdit();
        });
    }

    document.body.appendChild(menu);
    const closeMenu = function(ev) {
        if (!menu.contains(ev.target)) {
            menu.remove();
            document.removeEventListener('click', closeMenu);
        }
    };
    setTimeout(function() { document.addEventListener('click', closeMenu); }, 0);
}
window.showPatchContextMenu = showPatchContextMenu;

// ── Rename Modal ──
function showRenameModal(patch, onSave) {
    const backdrop = document.getElementById('rename-patch-modal-backdrop');
    const input = document.getElementById('rename-patch-input');
    const closeBtn = document.getElementById('rename-patch-close-btn');
    const cancelBtn = document.getElementById('rename-patch-btn-cancel');
    const saveBtn = document.getElementById('rename-patch-btn-save');

    if (!backdrop || !input) {
        const legacyName = prompt('New patch name:', patch.name);
        if (legacyName && legacyName.trim()) { onSave(legacyName.trim()); }
        return;
    }

    input.value = patch.name || '';
    backdrop.style.display = 'flex';
    setTimeout(() => { input.focus(); input.select(); }, 50);

    const closeModal = () => { backdrop.style.display = 'none'; };
    closeBtn.onclick = closeModal;
    cancelBtn.onclick = closeModal;

    // Fase 3 (§4.2): el nombre entra al modelo ya validado contra el protocolo SysEx
    // (máx 16 chars ASCII imprimibles). Si el usuario escribió caracteres no válidos
    // (unicode, control) o excedió la longitud, se normaliza y se avisa.
    const commitName = () => {
        const raw = input.value;
        const validator = (typeof window.PatchNameValidator === 'object' && window.PatchNameValidator) ? window.PatchNameValidator : null;
        let finalName;
        if (validator) {
            const result = validator.validate(raw);
            finalName = result.sanitized;
            if (!result.valid && result.errors.length) {
                alert(result.errors[0] + '\n\nSe usará: "' + (finalName || '\u2026') + '"');
            }
        } else {
            finalName = raw.trim();
        }
        if (finalName) { onSave(finalName); }
        closeModal();
    };

    saveBtn.onclick = commitName;
    input.onkeydown = (e) => {
        if (e.key === 'Enter') { commitName(); }
        else if (e.key === 'Escape') { closeModal(); }
    };
}
window.showRenameModal = showRenameModal;

// ── Category Picker ──
function showCategoryPicker(patch) {
    const CATEGORIES = ['None', 'Bass', 'Lead', 'Pad', 'FX', 'Keys', 'Perc', 'Synth', 'Other'];
    const current = patch.meta && patch.meta.category ? patch.meta.category : 'None';
    const backdrop = document.getElementById('category-picker-modal-backdrop');
    const optionsContainer = document.getElementById('cat-picker-options');
    const closeBtn = document.getElementById('cat-picker-close-btn');
    const cancelBtn = document.getElementById('cat-picker-btn-cancel');

    if (!backdrop || !optionsContainer) {
        let promptMsg = 'Set category for "' + patch.name + '":\n\n';
        CATEGORIES.forEach((c, i) => { promptMsg += (i + 1) + '. ' + c + (c === current ? ' *' : '') + '\n'; });
        const num = parseInt(prompt(promptMsg + '\nEnter number (1-' + CATEGORIES.length + ') or leave empty:'), 10);
        if (!isNaN(num) && num >= 1 && num <= CATEGORIES.length) {
            _applyPatchCategory(patch, CATEGORIES[num - 1]);
        }
        return;
    }

    // Usar template HTML para botones de categoría (event wiring por separado)
    optionsContainer.innerHTML = CATEGORIES.map((cat) => window._buildCatPickerBtnHtml(cat, cat === current || (cat === 'None' && !current))).join('');

    optionsContainer.querySelectorAll('.cat-picker-btn').forEach((btn, i) => {
        btn.onclick = () => {
            _applyPatchCategory(patch, CATEGORIES[i]);
            backdrop.style.display = 'none';
        };
    });

    backdrop.style.display = 'flex';
    const closeModal = () => { backdrop.style.display = 'none'; };
    closeBtn.onclick = closeModal;
    cancelBtn.onclick = closeModal;
}
window.showCategoryPicker = showCategoryPicker;
