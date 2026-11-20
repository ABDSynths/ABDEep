/**
 * @purpose Fetch Bank progress UI and native factory-bank reload helpers.
 * Extracted from browser_io_export.js.
 */
(function () {
    const Logger = globalThis.Logger || console;
    let _progress = 0;
    let _total = 128;

    function updateProgress(received, total) {
        if (received !== undefined) { _progress = received; }
        if (total !== undefined) { _total = total; }
        const lcdText = document.getElementById('lcd-text');
        const fetchBtn = document.getElementById('hw-fetch-from-synth');
        if (!lcdText) { return; }
        const pct = Math.round(_progress / _total * 100);
        const barLen = Math.round(_progress / _total * 20);
        const bar = '\u2588'.repeat(barLen) + '\u2591'.repeat(20 - barLen);
        const html = '<span class="lcd-sub-sm op-60">FETCHING BANK ' + window.currentHwBankLetter + '</span><br>'
            + '<strong class="lcd-sub">' + _progress + '/' + _total + '</strong><br>'
            + '<span class="lcd-sub-sm lcd-color-blue fetch-progress-bar">' + bar + ' ' + pct + '%</span>';
        window.lcdSafeUpdate(lcdText, html);
        if (fetchBtn) {
            fetchBtn.textContent = 'Fetching ' + _progress + '/' + _total + '...';
            fetchBtn.classList.add('is-loading');
        }
    }

    function onComplete() {
        const lcdText = document.getElementById('lcd-text');
        const fetchBtn = document.getElementById('hw-fetch-from-synth');
        if (lcdText) {
            const html = '<span class="lcd-label">FETCH COMPLETE</span><br>'
                + '<strong class="lcd-color-green">BANK ' + window.currentHwBankLetter + ' READY</strong>';
            window.lcdSafeUpdate(lcdText, html);
        }
        if (fetchBtn) {
            fetchBtn.textContent = 'Fetch Bank';
            fetchBtn.classList.remove('is-loading');
        }
        if (typeof window.renderHardwarePatches === 'function') { window.renderHardwarePatches(); }
    }

    async function reloadNativeBank(bridge) {
        if (!bridge || !bridge.isJuce || typeof bridge.readFactoryBankFile !== 'function') {
            return false;
        }
        const letter = window.currentHwBankLetter || 'A';
        try {
            const hexStr = await bridge.readFactoryBankFile(letter);
            if (!hexStr || typeof hexStr !== 'string' || hexStr.length === 0) {
                return false;
            }
            const cleanHex = hexStr.replace(/\s/g, '');
            const bytes = new Uint8Array(cleanHex.match(/.{1,2}/g).map((b) => parseInt(b, 16)));
            if (bytes.length < 291) { return false; }
            const patchSize = 291;
            const numPatches = Math.min(128, Math.floor(bytes.length / patchSize));
            const bankName = 'Factory Bank ' + letter;
            if (!window.loadedBanks[bankName]) { window.loadedBanks[bankName] = window.createEmptyBank(); }
            if (!window.hardwareBanks[letter]) { window.hardwareBanks[letter] = window.createEmptyBank(); }
            for (let i = 0; i < numPatches; i++) {
                const offset = i * patchSize;
                const unpackedBytes = window.unpack7to8(bytes.slice(offset + 10, offset + 288));
                const patchName = window.extractNameFromRawSysex(bytes, offset) || ('Factory Patch ' + (i + 1));
                window.loadedBanks[bankName][i] = {
                    index: i, name: patchName, unpackedBytes: unpackedBytes, meta: window.createDefaultMeta()
                };
                window.hardwareBanks[letter][i] = {
                    index: i, name: patchName, unpackedBytes: new Uint8Array(unpackedBytes), meta: window.createDefaultMeta()
                };
            }
            _progress = numPatches;
            _total = 128;
            onComplete();
            return true;
        } catch (e) {
            Logger.warn('[BankDump] Native bank reload fallback failed:', e);
            return false;
        }
    }

    function resetProgress() {
        _progress = 0;
        _total = 128;
    }

    window._browserFetchUi = { updateProgress, onComplete, reloadNativeBank, resetProgress };
})();
