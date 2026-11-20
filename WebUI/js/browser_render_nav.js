/**
 * @purpose Preset swap (drag & drop) and patch navigation helpers for the Bank Browser.
 * Extracted from browser_render.js.
 */
(function () {
    function swapPresets(src, dest) {
        const hw = window.hardwareBanks || {};
        const local = window.loadedBanks || {};
        const srcPatch = src.source === 'hw' ? hw[src.bank][src.index] : local[src.bank][src.index];
        const destPatch = dest.source === 'hw' ? hw[dest.bank][dest.index] : local[dest.bank][dest.index];
        if (!srcPatch || !destPatch) { return; }

        const tempBytes = new Uint8Array(destPatch.unpackedBytes);
        const tempName = destPatch.name;

        destPatch.unpackedBytes = new Uint8Array(srcPatch.unpackedBytes);
        destPatch.name = srcPatch.name;

        srcPatch.unpackedBytes = tempBytes;
        srcPatch.name = tempName;

        if (typeof window.renderHardwarePatches === 'function') {
            window.renderHardwarePatches();
        }
        if (typeof window.renderPatchesForBank === 'function') {
            window.renderPatchesForBank(window.currentActiveBank);
        }
        if (src.source !== 'hw' || dest.source !== 'hw') {
            if (typeof window._saveUserBanksToStorage === 'function') {
                window._saveUserBanksToStorage();
            }
        }
    }

    function navigatePatch(direction) {
        const local = window.loadedBanks || {};
        const bank = local[window.currentActiveBank];
        if (!bank) { return; }
        let newIdx = window.currentActivePatchIndex + direction;
        if (newIdx < 0) { newIdx = 127; }
        if (newIdx > 127) { newIdx = 0; }
        window.currentActivePatchIndex = newIdx;
        const patch = bank[newIdx];
        if (patch && patch.unpackedBytes) {
            if (typeof window.triggerMidiDump === 'function') {
                window.triggerMidiDump(patch);
            }
            const items = document.querySelectorAll('#browser-patches-grid .patch-item');
            items.forEach((el, i) => el.classList.toggle('active', i === newIdx));
        }
    }

    window.swapPresets = swapPresets;
    window.navigatePatch = navigatePatch;
})();
