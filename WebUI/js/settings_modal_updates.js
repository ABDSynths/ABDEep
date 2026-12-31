/**
 * Apertura, cierre y comprobación de actualizaciones del modal Settings / About.
 */

function openSettingsModal(tabName) {
    const modal = document.getElementById('settings-modal-backdrop');
    if (modal) {
        modal.style.display = 'flex';
        modal.classList.add('visible-flex');
        if (typeof window.populateMidiPortsLists === 'function') {
            window.populateMidiPortsLists();
        }
        if (typeof window.updateSettingsHardwareInfo === 'function') {
            window.updateSettingsHardwareInfo();
        }
        if (typeof window.ensureGlobalDumpButton === 'function') {
            window.ensureGlobalDumpButton();
        }
        if (typeof window.wireGlobalDumpButton === 'function') {
            window.wireGlobalDumpButton();
        }
        if (typeof window.requestGlobalDumpAndUpdate === 'function') {
            window.requestGlobalDumpAndUpdate();
        }
        if (tabName) {
            const tabBtn = modal.querySelector('.btn[data-tab="' + tabName + '"]');
            if (tabBtn) {tabBtn.click();}
        }
        if (typeof window._syncAdvancedSettingsUI === 'function') {window._syncAdvancedSettingsUI();}
    }
}

function closeSettingsModal() {
    const modal = document.getElementById('settings-modal-backdrop');
    if (modal) {
        modal.style.display = 'none';
        modal.classList.remove('visible-flex');
    }
}

let isCheckingUpdates = false;

function checkForUpdates() {
    if (typeof window.getAboutDialog === 'function') {
        const dlg = window.getAboutDialog();
        if (dlg && typeof dlg.checkForUpdates === 'function') {
            dlg.checkForUpdates();
            return;
        }
    }

    if (isCheckingUpdates) {return;}
    isCheckingUpdates = true;

    const statusEl = document.getElementById('about-update-status') || document.querySelector('.abd-about-status');
    const actionEl = document.getElementById('about-update-action') || document.querySelector('.abd-about-action');
    const downloadBtn = document.getElementById('about-download-update-btn') || document.querySelector('.abd-btn-download-update');
    const checkBtn = document.getElementById('about-check-updates-btn') || document.querySelector('.abd-btn-check-updates');

    if (statusEl) {
        statusEl.className = 'about-update-status abd-about-status text-warning warning';
        statusEl.textContent = 'Checking for updates...';
    }
    if (actionEl) {actionEl.hidden = true;}
    if (checkBtn) {checkBtn.disabled = true;}

    const currentVersion = '0.2.35';
    const repo = 'ABDSynths/ABDEep';

    const backend = (typeof window.getJuceBackend === 'function' && window.getJuceBackend())
        || (window.__JUCE__ && window.__JUCE__.backend)
        || (window.Juce && window.Juce.backend);
    if (backend && typeof backend.checkForUpdates === 'function') {
        backend.checkForUpdates();
        setTimeout(() => {
            isCheckingUpdates = false;
            if (checkBtn) {checkBtn.disabled = false;}
        }, 1500);
        return;
    }

    fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
        headers: { Accept: 'application/vnd.github.v3+json' }
    })
    .then(res => res.ok ? res.json() : Promise.reject(new Error(res.statusText)))
    .then(release => {
        isCheckingUpdates = false;
        if (checkBtn) {checkBtn.disabled = false;}

        const remoteTag = (release.tag_name || '').replace(/^v/, '');
        const parse = (v) => (v || '').split('.').map(n => parseInt(n, 10) || 0);
        const r = parse(remoteTag);
        const l = parse(currentVersion);
        let isNewer = false;
        const len = Math.max(r.length, l.length);
        for (let i = 0; i < len; i++) {
            const rv = r[i] || 0;
            const lv = l[i] || 0;
            if (rv !== lv) {
                isNewer = rv > lv;
                break;
            }
        }

        if (isNewer) {
            if (statusEl) {
                statusEl.className = 'about-update-status abd-about-status text-success success';
                statusEl.textContent = `New release available: v${remoteTag}`;
            }
            if (actionEl && downloadBtn) {
                actionEl.hidden = false;
                downloadBtn.href = release.html_url || `https://github.com/${repo}/releases/latest`;
                downloadBtn.textContent = `DOWNLOAD v${remoteTag}`;
            }
        } else {
            if (statusEl) {
                statusEl.className = 'about-update-status abd-about-status text-dim';
                statusEl.textContent = 'You are running the latest version.';
            }
            if (actionEl) {actionEl.hidden = true;}
        }
    })
    .catch(() => {
        isCheckingUpdates = false;
        if (checkBtn) {checkBtn.disabled = false;}
        if (statusEl) {
            statusEl.className = 'about-update-status abd-about-status text-dim';
            statusEl.textContent = 'You are running the latest version.';
        }
    });
}

window.openSettingsModal = openSettingsModal;
window.closeSettingsModal = closeSettingsModal;
window.checkForUpdates = checkForUpdates;
