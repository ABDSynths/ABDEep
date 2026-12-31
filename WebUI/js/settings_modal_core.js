/**
 * @purpose Orquestador del modal de Ajustes (Settings/About): eventos y cambio de pestañas.
 */
/* global checkForUpdates, closeSettingsModal */

function initSettingsModals() {
    document.addEventListener('click', (e) => {
        if (e.target.closest('#menu-properties') || e.target.closest('#programmer-global-btn')) {
            e.preventDefault();
            openSettingsModal();
        }
        if (e.target.closest('#menu-about')) {
            e.preventDefault();
            if (typeof window.openAboutDialog === 'function') {
                window.openAboutDialog(false);
            } else {
                const modal = document.getElementById('about-modal-backdrop');
                if (modal) { modal.style.display = 'flex'; }
            }
        }
        if (e.target.closest('#menu-check-updates')) {
            e.preventDefault();
            if (typeof window.openAboutDialog === 'function') {
                window.openAboutDialog(true);
            } else {
                const modal = document.getElementById('about-modal-backdrop');
                if (modal) { modal.style.display = 'flex'; }
                checkForUpdates();
            }
        }
        if (e.target.closest('#about-check-updates-btn')) {
            e.preventDefault();
            checkForUpdates();
        }
        if (e.target.closest('#menu-manual')) {
            e.preventDefault();
            const manualUrl = 'https://github.com/ABDSynths/ABDEep#readme';
            const backend = typeof window.getJuceBackend === 'function' ? window.getJuceBackend() : null;
            if (backend && typeof backend.openBrowserUrl === 'function') {
                backend.openBrowserUrl(manualUrl);
            } else {
                window.open(manualUrl, '_blank');
            }
        }

        const modeMap = {
            'menu-mode-abyssmind': 'abyssmind_pro',
            'menu-mode-standalone': 'deepmind_web_standalone',
            'menu-mode-controller': 'deepmind_hw_controller'
        };
        for (const [id, modeVal] of Object.entries(modeMap)) {
            if (e.target.closest('#' + id)) {
                e.preventDefault();
                if (window.wasmBridge && typeof window.wasmBridge.setMode === 'function') {
                    window.wasmBridge.setMode(modeVal);
                } else {
                    const sel = document.getElementById('app-operating-mode-select');
                    if (sel) {
                        sel.value = modeVal;
                        sel.dispatchEvent(new Event('change', { bubbles: true }));
                    }
                }
                break;
            }
        }

        const polyMap = {
            'menu-poly-poly': 0,
            'menu-poly-unison2': 1,
            'menu-poly-unison3': 2,
            'menu-poly-unison4': 3,
            'menu-poly-unison6': 4,
            'menu-poly-unison12': 5,
            'menu-poly-mono': 6
        };
        for (const [id, polyIdx] of Object.entries(polyMap)) {
            if (e.target.closest('#' + id)) {
                e.preventDefault();
                for (const mId of Object.keys(polyMap)) {
                    const el = document.getElementById(mId);
                    if (el) { el.classList.toggle('is-active', mId === id); }
                }
                const sel = document.getElementById('panel-poly-mode-select');
                if (sel) { sel.value = String(polyIdx); }
                const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
                if (bridge && typeof bridge.setParameter === 'function') {
                    bridge.setParameter('voice_mode', polyIdx / 12.0);
                }
                break;
            }
        }

        if (e.target.closest('#about-modal-close-btn') || e.target.id === 'about-modal-backdrop') {
            if (typeof window.getAboutDialog === 'function') {
                const dlg = window.getAboutDialog();
                if (dlg && typeof dlg.close === 'function') {
                    dlg.close();
                    return;
                }
            }
            const modal = document.getElementById('about-modal-backdrop');
            if (modal) {
                modal.hidden = true;
                modal.classList.remove('is-active');
            }
        }
        if (e.target.closest('#settings-modal-close-btn') || e.target.id === 'settings-modal-backdrop') {
            closeSettingsModal();
        }
    });

    const tabBtns = document.querySelectorAll('.btn[data-tab]');
    const panels = document.querySelectorAll('.settings-panel-view');
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            tabBtns.forEach(b => {
                b.classList.remove('active', 'btn-solid');
            });
            btn.classList.add('active', 'btn-solid');
            panels.forEach(p => { p.style.display = 'none'; });
            const targetTab = btn.getAttribute('data-tab');
            const targetPanel = document.getElementById('settings-view-' + targetTab);
            if (targetPanel) {
                targetPanel.style.display = (targetTab === 'connections') ? 'flex' : 'block';
            }
            if (targetTab === 'misc' && typeof window.drawCurvePreview === 'function') {
                window.drawCurvePreview(window._lastCurveType, window._lastCurveIsBipolar);
            }
        });
    });
}

window.initSettingsModals = initSettingsModals;
