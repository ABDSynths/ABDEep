/**
 * @purpose SysEx paste from clipboard logic extracted from browser_io.js.
 * Contains pasteSysexFromClipboard() — manages the paste modal, validates, and applies SysEx data.
 *
 * @depends browser_io_parse.js (parseSysexText, parseSysexBytes)
 * @depends browser_persistence.js (createDefaultMeta, _saveUserBanksToStorage)
 */

/* global parseSysexText, parseSysexBytes */

/**
 * Open the paste SysEx modal, let the user paste hex text, parse it, and apply to a bank slot.
 * @param {string} [targetBankName] - Target bank name (defaults to currentActiveBank)
 * @param {number} [targetPatchIndex] - Target patch index (defaults to currentActivePatchIndex)
 * @returns {boolean} false if bank is factory-locked or modal elements missing
 */
function pasteSysexFromClipboard(targetBankName, targetPatchIndex) {
    const bankName = targetBankName || window.currentActiveBank;
    const patchIdx = (targetPatchIndex !== undefined && targetPatchIndex !== null && targetPatchIndex >= 0)
        ? targetPatchIndex
        : (window.currentActivePatchIndex >= 0 ? window.currentActivePatchIndex : 0);

    const factoryBanks = window.FACTORY_BANKS_LIST || [
        'Factory Bank A', 'Factory Bank B', 'Factory Bank C', 'Factory Bank D',
        'Factory Bank E', 'Factory Bank F', 'Factory Bank G', 'Factory Bank H'
    ];
    if (factoryBanks.includes(bankName)) {
        alert('No está permitido pegar ni sobreescribir presets en bancos de fábrica.');
        return false;
    }

    const backdrop = document.getElementById('paste-sysex-modal-backdrop');
    const textarea = document.getElementById('paste-sysex-textarea');
    const statusEl = document.getElementById('paste-sysex-status');
    if (statusEl) { statusEl.classList.add('paste-status'); }

    function setPasteStatus(type, msg) {
        if (!statusEl) { return; }
        statusEl.classList.remove('target', 'success', 'warning', 'error');
        statusEl.classList.add(type);
        if (msg !== undefined) { statusEl.textContent = msg; }
    }

    const applyBtn = document.getElementById('paste-sysex-btn-apply');
    const cancelBtn = document.getElementById('paste-sysex-btn-cancel');
    const closeBtn = document.getElementById('paste-sysex-close-btn');
    if (!backdrop || !textarea) { return false; }

    textarea.value = '';
    const slotNum = (patchIdx + 1).toString().padStart(3, '0');
    setPasteStatus('target', 'Target: ' + bankName + ' [Slot ' + slotNum + ']');
    backdrop.classList.add('visible-flex');

    const hasClipboard = navigator.clipboard && typeof navigator.clipboard.readText === 'function';
    if (hasClipboard) {
        navigator.clipboard.readText().then((text) => {
            if (text && text.trim()) { textarea.value = text.trim(); }
            setTimeout(() => { textarea.focus(); textarea.select(); }, 50);
        }).catch(() => setTimeout(() => { textarea.focus(); }, 50));
    } else {
        setTimeout(() => { textarea.focus(); }, 50);
    }

    const closeModal = () => backdrop.classList.remove('visible-flex');
    if (closeBtn) { closeBtn.onclick = closeModal; }
    if (cancelBtn) { cancelBtn.onclick = closeModal; }

    const readClipBtn = document.getElementById('paste-sysex-btn-read-clip');
    if (readClipBtn) {
        readClipBtn.onclick = function() {
            if (!hasClipboard) {
                setPasteStatus('warning', 'Navegador en contexto no seguro. Haz clic en el cuadro de texto y pulsa Ctrl+V para pegar.');
                textarea.focus();
                return;
            }
            navigator.clipboard.readText().then((text) => {
                if (text && text.trim()) {
                    textarea.value = text.trim();
                    setPasteStatus('success', 'Contenido pegado del portapapeles (' + text.trim().length + ' caracteres)');
                } else {
                    setPasteStatus('warning', 'Portapapeles sin texto simple directo. Si usaste Win+V, haz clic dentro del cuadro y pulsa Ctrl+V.');
                    textarea.focus();
                }
            }).catch(() => {
                setPasteStatus('warning', 'Permisos de portapapeles bloqueados. Haz clic en el cuadro de texto y pulsa Ctrl+V para pegar (o Win+V).');
                textarea.focus();
            });
        };
    }

    if (applyBtn) {
        applyBtn.onclick = function() {
            try {
                const content = textarea.value;
                if (!content || !content.trim()) { setPasteStatus('error', 'Ingresa o pega un texto SysEx Hexadecimal.'); return; }
                const rawBytes = parseSysexText(content);
                if (!rawBytes) { setPasteStatus('error', 'Texto no válido. Revisa formato hex.'); return; }
                const parsedPatch = parseSysexBytes(rawBytes);
                if (!parsedPatch || !parsedPatch.unpackedBytes) {
                    setPasteStatus('error', 'Formato SysEx incompatible o no se pudo extraer preset.');
                    return;
                }
                const bank = window.loadedBanks ? window.loadedBanks[bankName] : null;
                if (!bank) { setPasteStatus('error', 'Banco "' + bankName + '" no encontrado.'); return; }
                if (!bank[patchIdx]) { setPasteStatus('error', 'Slot ' + patchIdx + ' no válido en "' + bankName + '".'); return; }

                const existingPatch = bank[patchIdx];
                const isExistingFilled = existingPatch.unpackedBytes && existingPatch.name && existingPatch.name.indexOf('[Empty Slot') !== 0;

                const doApply = function() {
                    bank[patchIdx].name = parsedPatch.name;
                    bank[patchIdx].unpackedBytes = new Uint8Array(parsedPatch.unpackedBytes);
                    bank[patchIdx].meta = parsedPatch.meta ? JSON.parse(JSON.stringify(parsedPatch.meta)) : (window.createDefaultMeta ? window.createDefaultMeta() : {});
                    if (typeof window.renderPatchesForBank === 'function') { window.renderPatchesForBank(bankName); }
                    if (typeof window._saveUserBanksToStorage === 'function') { window._saveUserBanksToStorage(); }
                    closeModal();
                };

                if (isExistingFilled && statusEl) {
                    statusEl.innerHTML = '';
                    setPasteStatus('warning');

                    const warnText = document.createElement('span');
                    warnText.textContent = 'Sobreescribir "' + existingPatch.name + '" (Slot ' + slotNum + ') con "' + parsedPatch.name + '"?  ';
                    statusEl.appendChild(warnText);

                    const confirmBtn = document.createElement('button');
                    confirmBtn.textContent = 'Sí, sobreescribir';
                    confirmBtn.className = 'btn-confirm';
                    confirmBtn.onclick = (ev) => { ev.stopPropagation(); doApply(); };
                    statusEl.appendChild(confirmBtn);

                    const denyBtn = document.createElement('button');
                    denyBtn.textContent = 'Cancelar';
                    denyBtn.className = 'btn-deny';
                    denyBtn.onclick = (ev) => {
                        ev.stopPropagation();
                        setPasteStatus('target', 'Target: ' + bankName + ' [Slot ' + slotNum + ']');
                    };
                    statusEl.appendChild(denyBtn);
                } else {
                    doApply();
                }
            } catch (err) {
                Logger.error('[PasteSysEx] Error in Process & Paste:', err);
                setPasteStatus('error', 'Error: ' + err.message);
            }
        };
    }
}

window.pasteSysexFromClipboard = pasteSysexFromClipboard;
