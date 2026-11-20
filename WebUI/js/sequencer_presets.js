/**
 * @purpose Handles loading, applying, and saving Control Sequencer presets.
 * @purpose_en Control Sequencer presets service.
 */

const DEFAULT_SEQ_PRESETS = [
    { name: 'Staircase', steps: Array(32).fill(0).map((_, i) => Math.round((i / 31) * 255)) },
    {
        name: 'Triangle Wave',
        steps: Array(32).fill(0).map((_, i) => {
            const phase = (i / 16) % 2.0;
            return Math.round((phase < 1.0 ? phase : 2.0 - phase) * 255);
        })
    },
    { name: 'Random Walk', steps: Array(32).fill(0).map(() => Math.round(Math.random() * 255)) }
];

function _loadUserSeqPresets() {
    try {
        const raw = localStorage.getItem('abd-eep-seq-presets');
        if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed) && parsed.length > 0) {
                let allValid = true;
                const sanitized = parsed.map((p) => {
                    if (!p || !Array.isArray(p.steps) || p.steps.length !== 32) {
                        allValid = false;
                        const match = DEFAULT_SEQ_PRESETS.find((d) => d.name === (p && p.name));
                        return match
                            ? { name: p.name, steps: match.steps }
                            : { name: (p && p.name) || 'Preset', steps: Array(32).fill(0).map((_, i) => Math.round((i / 31) * 255)) };
                    }
                    return p;
                });
                if (!allValid) { localStorage.setItem('abd-eep-seq-presets', JSON.stringify(sanitized)); }
                return sanitized;
            }
        }
    } catch (e) {}
    localStorage.setItem('abd-eep-seq-presets', JSON.stringify(DEFAULT_SEQ_PRESETS));
    return DEFAULT_SEQ_PRESETS;
}
window._loadUserSeqPresets = _loadUserSeqPresets;

window.initSequencerPresets = function() {
    const presetsList = document.getElementById('modal-seq-presets-list');
    const loadPresetBtn = document.getElementById('modal-seq-load-preset');
    const savePresetBtn = document.getElementById('modal-seq-save-preset');
    let selectedPreset = null;

    function appendPresetItem(presetObj, html, isUser) {
        const item = document.createElement('div');
        item.className = 'preset-item seq-preset-list-item text-sm text-primary';
        item.innerHTML = html;

        const isDeleteTarget = (ev) => isUser && ev.target.closest('.delete-seq-preset-btn');
        item.addEventListener('click', (e) => {
            if (!isDeleteTarget(e)) { selectItem(item, presetObj); }
        });
        item.addEventListener('dblclick', (e) => {
            if (isDeleteTarget(e)) { return; }
            selectItem(item, presetObj);
            if (loadPresetBtn) { loadPresetBtn.click(); }
        });

        if (isUser) {
            const delBtn = item.querySelector('.delete-seq-preset-btn');
            if (delBtn) {
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    deleteSeqPreset(presetObj.name);
                });
            }
        }
        presetsList.appendChild(item);
    }

    function renderPresetsList() {
        if (!presetsList) { return; }
        presetsList.innerHTML = '';

        const delIcon = '<svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><line x1="4" y1="4" x2="12" y2="12"/><line x1="12" y1="4" x2="4" y2="12"/></svg>';
        _loadUserSeqPresets().forEach((p) => {
            // Fase 3 (§4.1): p.name proviene de localStorage (dato externo) → escapar
            appendPresetItem(p, `<span style="font-weight:bold;color:var(--accent-pink)">${escapeHtml(p.name)}</span>`
                + `<span class="delete-seq-preset-btn" role="button" tabindex="0" aria-label="Delete preset" style="color:var(--text-faint);font-size:10px;cursor:pointer;padding:0 4px;">${delIcon}</span>`, true);
        });

        if (window.FACTORY_SEQ_PRESETS) {
            window.FACTORY_SEQ_PRESETS.forEach((p) => {
                appendPresetItem(p, `<span style="color:var(--text-dim)">${escapeHtml(p.name)}</span> <span style="font-size:8px;color:var(--text-faint)">Factory</span>`, false);
            });
        }
    }

    function applyPreset(presetObj) {
        if (!presetObj) { return; }
        let steps = presetObj.steps;
        if (!Array.isArray(steps) || steps.length !== 32) {
            const match = DEFAULT_SEQ_PRESETS.find((d) => d.name === presetObj.name);
            steps = match ? match.steps : Array(32).fill(0).map((_, i) => Math.round((i / 31) * 255));
        }

        const activeBank = (window.loadedBanks && window.currentActiveBank) ? window.loadedBanks[window.currentActiveBank] : null;
        const patch = (activeBank && window.currentActivePatchIndex !== -1) ? activeBank[window.currentActivePatchIndex] : null;
        for (let i = 0; i < 32; i++) {
            const rawByte = Math.max(0, Math.min(255, steps[i]));
            window.seqStepsRaw[i] = rawByte;
            window.seqStepsValues[i] = rawByte === 0 ? 0 : rawByte - 128;
            if (patch && patch.unpackedBytes) { patch.unpackedBytes[123 + i] = rawByte; }
            if (getBridge()) { getBridge().setParameter(`seq_step_${i + 1}`, rawByte / 255.0); }
            if (typeof window.updateStepVisual === 'function') { window.updateStepVisual(i); }
        }
        if (typeof window.syncSeqCanvasFromValues === 'function') { window.syncSeqCanvasFromValues(); }

        const lcd = document.getElementById('lcd-text');
        if (lcd) {
            let sum = 0;
            let count = 0;
            for (let pi = 0; pi < 32; pi++) {
                if (Math.abs(window.seqStepsValues[pi]) > 5) { sum += pi; count++; }
            }
            const avgPos = count > 0 ? Math.round(sum / count) : 16;
            const bar = (typeof window._genPosBar === 'function') ? window._genPosBar(avgPos, 18) : '';
            const html = (typeof window._genLcdBarHtml === 'function')
                ? window._genLcdBarHtml('seq_preset', { header: 'SEQ PRESET LOADED', presetName: presetObj.name, bar, meta: '32 steps \u00B7 avg pos: ' + avgPos })
                : 'SEQ PRESET: ' + presetObj.name;
            if (typeof window.lcdSafeUpdate === 'function') { window.lcdSafeUpdate(lcd, html, 'seq_preset'); }
        }
    }

    function selectItem(itemEl, presetObj) {
        presetsList.querySelectorAll('.preset-item').forEach((i) => {
            i.style.background = 'transparent';
            i.classList.remove('selected');
        });
        itemEl.style.background = 'color-mix(in srgb, var(--accent-pink) 20%, transparent)';
        itemEl.classList.add('selected');
        selectedPreset = presetObj;
        applyPreset(presetObj);
    }

    function deleteSeqPreset(name) {
        const filtered = _loadUserSeqPresets().filter((p) => p.name !== name);
        localStorage.setItem('abd-eep-seq-presets', JSON.stringify(filtered));
        renderPresetsList();
    }

    renderPresetsList();

    if (loadPresetBtn) {
        loadPresetBtn.addEventListener('click', () => {
            if (selectedPreset) { applyPreset(selectedPreset); }
        });
    }

    if (savePresetBtn) {
        savePresetBtn.addEventListener('click', () => {
            if (window.currentActiveBank && window.currentActiveBank.startsWith('Factory Bank')) {
                alert('Cannot save sequences on factory patches. Please copy this patch to a User Bank first.');
                return;
            }
            const name = prompt('Enter a name for the new sequence preset:');
            const cleanName = name ? name.trim().replace(/[<>"'&]/g, '') : '';
            if (!cleanName) { return; }

            const currentSteps = [];
            for (let i = 0; i < 32; i++) {
                currentSteps.push(window.seqStepsRaw[i] !== undefined ? window.seqStepsRaw[i] : 128);
            }
            const userPresets = _loadUserSeqPresets();
            const existingIdx = userPresets.findIndex((p) => p.name === cleanName);
            const newPreset = { name: cleanName, steps: currentSteps };
            if (existingIdx >= 0) { userPresets[existingIdx] = newPreset; }
            else { userPresets.push(newPreset); }

            localStorage.setItem('abd-eep-seq-presets', JSON.stringify(userPresets));
            renderPresetsList();
        });
    }
};
