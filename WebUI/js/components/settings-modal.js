/**
 * @component settings-modal
 * @purpose Settings & Global Preferences modal facade
 * Templates extracted to settings_modal_tabs.js
 * @classification UI Component
 */
(function () {
    function buildSettingsTemplate() {
        const tabButtons = [
            { name: 'connections', label: 'Connections' },
            { name: 'routing', label: 'Routing' },
            { name: 'misc', label: 'Misc' },
            { name: 'dump', label: 'Dump' },
            { name: 'midilearn', label: 'MIDI Learn' },
            { name: 'keyboard', label: 'Keyboard' },
            { name: 'advanced', label: 'Advanced' },
            { name: 'global', label: 'Global' }
        ];

        let tabContent = '';
        tabContent += (window.SETTINGS_TAB_CONNECTIONS || '');
        tabContent += (window.SETTINGS_TAB_ROUTING || '');
        tabContent += (window.SETTINGS_TAB_MISC || '');
        tabContent += (window.SETTINGS_TAB_DUMP || '');
        tabContent += (window.SETTINGS_TAB_MIDILEARN || '');
        tabContent += (window.SETTINGS_TAB_KEYBOARD || '');
        tabContent += (window.SETTINGS_TAB_ADVANCED || '');
        tabContent += (window.SETTINGS_TAB_GLOBAL || '');

        return `
        <div class="modal-backdrop" id="settings-modal-backdrop" style="display:none;z-index:5000">
            <div class="modal" data-accent="orange" style="width:800px">
                <div class="abd-modal-head modal-header">
                    <div class="abd-modal-title-row">
                        <span class="abd-modal-badge">CONFIG</span>
                        <h2 class="abd-modal-title">Settings &amp; Global Preferences</h2>
                        <span class="abd-modal-sub">MIDI · Routing · Calibration</span>
                    </div>
                    <div class="abd-modal-actions">
                        <button type="button" class="abd-modal-close-btn close-btn" id="settings-modal-close-btn" aria-label="Cerrar"><svg viewBox="0 0 24 24" width="14" height="14" stroke="currentColor" stroke-width="2.5" fill="none" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></button>
                    </div>
                </div>
                <div class="modal-body" style="background:var(--bg-elevated);overflow-y:auto">
                    <div class="flex-row" style="gap:2px;background:var(--bg-elevated);padding:2px;border-radius:var(--radius)">
                        ${tabButtons.map(function (tb) {
                            return '<button class="btn btn-sm btn-solid' + (tb.name === 'connections' ? ' active' : '') + '" data-tab="' + tb.name + '" style="flex:1;font-size:var(--text-base);border:none' + (tb.name !== 'connections' ? ';background:var(--bg-hover);color:var(--text-secondary)' : '') + '">' + tb.label + '</button>';
                        }).join('')}
                    </div>
                    <div id="settings-tab-content" style="min-height:250px">
                        ${tabContent}
                    </div>
                </div>
            </div>
        </div>
        ${window.SETTINGS_ABOUT_MODAL || ''}`;
    }

    class SettingsModal extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = buildSettingsTemplate();
            }
        }
    }

    if (!customElements.get('settings-modal')) {
        customElements.define('settings-modal', SettingsModal);
    }
})();
