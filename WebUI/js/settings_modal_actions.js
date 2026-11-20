/**
 * Botones de acciones auxiliares del modal Settings: resync MIDI, info de hardware y dump global.
 */

function initResyncButton() {
    const resyncBtn = document.getElementById('settings-midi-resync');
    if (resyncBtn) {
        resyncBtn.addEventListener('click', async () => {
            if (!getBridge()) {return;}
            resyncBtn.disabled = true;
            resyncBtn.textContent = 'Scanning...';
            resyncBtn.classList.add('btn-loading');
            await getBridge().resetMidiConnection();
            if (typeof window.populateMidiPortsLists === 'function') {
                window.populateMidiPortsLists();
            }
            if (typeof window.updateSettingsHardwareInfo === 'function') {
                window.updateSettingsHardwareInfo();
            }
            resyncBtn.disabled = false;
            resyncBtn.textContent = 'Rescan MIDI';
            resyncBtn.classList.remove('btn-loading');
        });
    }
}

function initSynthInfoRefresh() {
    const synthInfoRefreshBtn = document.getElementById('settings-synth-info-refresh');
    if (synthInfoRefreshBtn) {
        synthInfoRefreshBtn.addEventListener('click', async () => {
            if (!getBridge()) {return;}
            synthInfoRefreshBtn.disabled = true;
            synthInfoRefreshBtn.textContent = '...';
            try {
                await getBridge().isConnected();
                if (typeof window.updateSettingsHardwareInfo === 'function') {
                    window.updateSettingsHardwareInfo();
                }
            } catch (e) {
                (globalThis.Logger || console).warn('[Settings] Synth info refresh failed:', e);
            }
            synthInfoRefreshBtn.disabled = false;
            synthInfoRefreshBtn.textContent = 'Sync';
        });
    }
}

function initGlobalRefreshButton() {
    const globalRefreshBtn = document.getElementById('settings-global-refresh');
    if (globalRefreshBtn) {
        globalRefreshBtn.addEventListener('click', function(e) {
            e.preventDefault();
            if (typeof window.requestGlobalDumpAndUpdate === 'function') {
                window.requestGlobalDumpAndUpdate('settings-global-dump-status-panel');
            }
        });
    }
}

window.initResyncButton = initResyncButton;
window.initSynthInfoRefresh = initSynthInfoRefresh;
window.initGlobalRefreshButton = initGlobalRefreshButton;
