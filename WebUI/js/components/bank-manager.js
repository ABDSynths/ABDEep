/**
 * @component bank-manager-modal
 * @purpose Bank & Preset Manager + Save As modals
 * @classification UI Component
 */
(function() {
    const template = `
        <!-- SAVE AS MODAL -->
        <div class="modal-backdrop" id="saveas-modal-backdrop" style="display:none;z-index:var(--z-modal-nested)">
            <div class="modal" data-accent="orange" role="dialog" aria-modal="true" aria-label="Save Patch As" style="width:820px;height:580px">
                <div class="modal-header">
                    <h2>Save Patch As (Select Destination)</h2>
                    <div class="close-btn" id="saveas-close-btn" role="button" tabindex="0" aria-label="Close Save As">&times;</div>
                </div>
                
                <div class="flex-row gap-15" style="padding:15px;overflow:hidden;flex:1">
                    <div class="flex-col bg-surface" style="width:200px;border:1px solid var(--border-dim);border-radius:var(--radius);padding:8px">
                        <span class="text-uppercase text-bold text-dim" style="font-size:var(--text-sm);margin-bottom:5px">1. Select Bank</span>
                        <div id="saveas-banks-list" class="flex-col gap-4 overflow-y-auto flex-1"></div>
                    </div>
                    <div class="flex-col bg-surface flex-1" style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:8px">
                        <span class="text-uppercase text-bold text-dim" style="font-size:var(--text-sm);margin-bottom:5px">2. Select Destination Slot</span>
                        <div id="saveas-slots-grid" class="flex-1 overflow-y-auto" style="display:grid;grid-template-columns:repeat(3,1fr);grid-auto-rows:28px;gap:4px"></div>
                    </div>
                </div>

                <div class="modal-footer justify-between">
                    <div class="flex-row gap-10 items-center flex-1">
                        <span class="text-uppercase text-bold" style="font-size:var(--text-base);color:var(--text-dim)">Patch Name:</span>
                        <input type="text" id="saveas-preset-name" class="modal-input" style="width:60%" placeholder="My Custom Patch">
                    </div>
                    <div class="flex-row gap-10">
                        <button class="manager-btn" id="saveas-btn-cancel" style="background:var(--bg-hover);color:var(--text-primary)">Cancel</button>
                        <button class="manager-btn btn-solid" id="saveas-btn-confirm" style="padding:6px 20px;font-size:var(--text-base)">Save Patch</button>
                    </div>
                </div>
            </div>
        </div>
        <!-- PASTE SYSEX EDITOR MODAL -->
        <div class="modal-backdrop" id="paste-sysex-modal-backdrop" style="display:none;position:absolute;inset:0;width:100%;height:100%;z-index:var(--z-modal-nested);background:var(--backdrop-strong)">
            <div class="modal" data-accent="teal" role="dialog" aria-modal="true" aria-label="Paste or Edit SysEx Data" style="width:640px;height:460px;display:flex;flex-direction:column">
                <div class="modal-header">
                    <h2><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="4" y="3" width="8" height="11" rx="1"/><path d="M6 3V2h4v1"/></svg> Paste / Edit SysEx Data</h2>
                    <div class="close-btn" id="paste-sysex-close-btn" role="button" tabindex="0" aria-label="Close Paste SysEx">&times;</div>
                </div>
                <div class="modal-body flex-col" style="padding:15px;flex:1;gap:10px;overflow:hidden">
                    <div style="font-size:11px;color:var(--text-secondary)">
                        Pega texto SysEx en formato Hex (soporta <code>Win+V</code>, espacios, saltos de línea o prefijos <code>0x</code>). Puedes editar valores a mano antes de procesar:
                    </div>
                    <textarea id="paste-sysex-textarea" style="flex:1;width:100%;background:var(--bg-deepest);border:1px solid var(--border-dim);color:var(--text-primary);font-family:monospace;font-size:11px;padding:10px;border-radius:var(--radius-xs);resize:none;outline:none" placeholder="F0 00 20 32 20 7F 02 07 ... F7"></textarea>
                    <div id="paste-sysex-status" style="font-size:11px;font-weight:bold;min-height:16px;color:var(--accent-teal)"></div>
                </div>
                <div class="modal-footer justify-between" style="padding:10px 15px;border-top:1px solid var(--border-dim)">
                    <div class="flex-row gap-10">
                        <button class="manager-btn" id="paste-sysex-btn-clear" style="background:var(--bg-hover);color:var(--text-secondary)">Clear</button>
                        <button class="manager-btn" id="paste-sysex-btn-read-clip" style="background:color-mix(in srgb,var(--accent-teal) 20%,transparent);border-color:var(--accent-teal);color:var(--accent-teal)"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="4" y="3" width="8" height="11" rx="1"/><path d="M6 3V2h4v1"/></svg> Paste from Clipboard</button>
                    </div>
                    <div class="flex-row gap-10">
                        <button class="manager-btn" id="paste-sysex-btn-cancel" style="background:var(--bg-hover);color:var(--text-primary)">Cancel</button>
                        <button class="manager-btn btn-solid" id="paste-sysex-btn-apply" style="padding:6px 20px;font-size:var(--text-base);background:var(--accent-teal);color:var(--text-on-accent);border-color:var(--accent-teal)">Process & Paste</button>
                    </div>
                </div>
            </div>
        </div>

        <!-- RENAME PRESET MODAL -->
        <div class="modal-backdrop" id="rename-patch-modal-backdrop" style="display:none;position:absolute;inset:0;width:100%;height:100%;z-index:var(--z-modal-nested);background:var(--backdrop-overlay)">
            <div class="modal" data-accent="orange" role="dialog" aria-modal="true" aria-label="Rename Preset" style="width:420px;height:auto;display:flex;flex-direction:column">
                <div class="modal-header">
                    <h2><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5l2 2-8 8H3.5v-2z"/></svg> Rename Preset</h2>
                    <div class="close-btn" id="rename-patch-close-btn" role="button" tabindex="0" aria-label="Close Rename Preset">&times;</div>
                </div>
                <div class="modal-body flex-col" style="padding:15px;gap:12px">
                    <span style="font-size:12px;color:var(--text-secondary)">Enter new patch name (max 15 characters):</span>
                    <input type="text" id="rename-patch-input" maxlength="15" class="modal-input" style="width:100%;font-size:14px;padding:8px" placeholder="Preset Name">
                </div>
                <div class="modal-footer justify-end" style="padding:10px 15px;gap:10px;border-top:1px solid var(--border-dim)">
                    <button class="manager-btn" id="rename-patch-btn-cancel">Cancel</button>
                    <button class="manager-btn btn-solid" id="rename-patch-btn-save" style="padding:6px 20px">Save Name</button>
                </div>
            </div>
        </div>

        <!-- CATEGORY PICKER MODAL -->
        <div class="modal-backdrop" id="category-picker-modal-backdrop" style="display:none;position:absolute;inset:0;width:100%;height:100%;z-index:var(--z-modal-nested);background:var(--backdrop-overlay)">
            <div class="modal" data-accent="blue" role="dialog" aria-modal="true" aria-label="Select Category" style="width:380px;height:auto;display:flex;flex-direction:column">
                <div class="modal-header">
                    <h2><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M2 8.5V3h5.5l6.5 6.5-5.5 5.5z"/><circle cx="5.2" cy="5.8" r="0.9" fill="currentColor"/></svg> Select Category</h2>
                    <div class="close-btn" id="cat-picker-close-btn" role="button" tabindex="0" aria-label="Close Category Picker">&times;</div>
                </div>
                <div class="modal-body flex-col" style="padding:15px;gap:8px" id="cat-picker-options"></div>
                <div class="modal-footer justify-end" style="padding:10px 15px;border-top:1px solid var(--border-dim)">
                    <button class="manager-btn" id="cat-picker-btn-cancel">Cancel</button>
                </div>
            </div>
        </div>
    `;

    class BankManagerModal extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
                this.querySelectorAll('.close-btn').forEach((btn) => {
                    btn.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); btn.click(); }
                    });
                });
            }
        }
    }
    customElements.define('bank-manager-modal', BankManagerModal);
})();
