/**
 * @component fx-modal-templates-html
 * @purpose Rack modal & per-slot HTML builder extracted from fx_modal_templates.js.
 * @classification UI Component Submodule
 */
(function() {
    function fxSlotHTML(id) {
        return `
            <div class="fx-slot-column flex-col${id === 1 ? ' selected' : ''}" id="fx-slot-${id}" style="background:var(--bg-surface);border:1px solid ${id === 1 ? 'var(--accent-primary)' : 'var(--border-dim)'};border-radius:var(--radius);padding:8px;gap:6px;cursor:pointer">
                <div class="flex-row justify-between items-center" style="margin-bottom:2px">
                    <span class="text-bold" style="font-size:var(--text-xs);color:var(--text-dim)">FX${id}</span>
                    <select class="fx-type-select modal-select" data-slot="${id}" style="display:none" aria-hidden="true">${window.FX_TYPE_OPTIONS}</select>
                </div>
                <button type="button" class="fx-type-mini-display flex-row items-center justify-center" id="fx${id}-type-mini-display" data-slot="${id}" style="appearance:none;width:100%;background:var(--bg-deepest);height:32px;border:1px solid var(--border-dim);border-radius:var(--radius-sm);font-size:var(--text-xs);color:var(--accent-blue);font-family:'Share Tech Mono',monospace;cursor:pointer;padding:0 6px" title="Clic para seleccionar modelo DSP (56 Modelos)">Bypass</button>
                <div class="flex-col items-center" style="gap:3px">
                    <select class="fx-preset-select modal-select" data-slot="${id}" style="font-size:var(--text-2xs);padding:1px;width:100%">
                        <option value="" disabled selected>-- Select Preset --</option>
                    </select>
                    <div class="flex-row" style="gap:3px;width:100%">
                        <button class="btn btn-xs fx-preset-load-btn" data-slot="${id}" style="flex:1;font-size:var(--text-2xs);padding:2px 0" data-ctrl-tooltip="Load selected preset">Load</button>
                        <button class="btn btn-xs fx-preset-save-btn" data-slot="${id}" style="flex:1;font-size:var(--text-2xs);padding:2px 0" data-ctrl-tooltip="Save current slot as preset">Save</button>
                        <button class="btn btn-xs fx-preset-delete-btn" data-slot="${id}" style="flex:1;font-size:var(--text-2xs);padding:2px 0" data-ctrl-tooltip="Delete selected preset">Del</button>
                    </div>
                </div>
                <div class="flex-row items-center" style="justify-content:center;margin:2px 0">
                    <div class="ctrl-unit flex-col items-center" data-param="fx${id}_gain" style="width:80%"><span class="label text-xs">Gain</span><div class="v-slider" style="height:55px"><div class="track"></div><div class="handle"></div></div></div>
                </div>
                <div class="fx-slot-art-card" id="fx${id}-art-card" data-slot="${id}" data-ctrl-tooltip="Open dedicated photorealistic 19'' faceplate editor">
                    <div class="fx-slot-art-header">
                        <span class="fx-slot-screw"></span>
                        <div class="fx-slot-art-status">
                            <span class="fx-slot-led is-active" id="fx${id}-art-led"></span>
                            <span id="fx${id}-art-status">ON</span>
                        </div>
                        <span class="fx-slot-screw"></span>
                    </div>
                    <div class="fx-slot-thumb-frame">
                        <img id="fx${id}-art-img" class="fx-slot-art-img" src="assets/fx/models/generic.webp" alt="FX Faceplate" />
                        <span class="fx-slot-bypass-badge">BYPASS</span>
                    </div>
                    <button type="button" class="fx-edit-faceplate-btn" data-slot="${id}" data-ctrl-tooltip="Open dedicated photorealistic 19'' faceplate editor">&#9654; FACEPLATE</button>
                </div>
                <div id="fx${id}-knobs" class="fx-slot-knobs"></div>
            </div>
        `;
    }

    function buildTemplate() {
        return `
        <div class="modal-backdrop" id="fx-modal-backdrop" style="display:none;z-index:5000">
            <div class="modal" data-accent="blue" style="width:860px">
                <div class="modal-header">
                    <h2>Effects Engine Rack</h2>
                    <div class="close-btn" id="fx-modal-close-btn" data-ctrl-tooltip="Close Effects Engine modal">&times;</div>
                </div>
                
                <div class="modal-body" style="overflow-y:auto">
                    <div style="display:grid;grid-template-columns:repeat(4,1.25fr) 1.5fr;gap:12px">
                        ${[1, 2, 3, 4].map(fxSlotHTML).join('')}

                        <div class="flex-col bg-surface" style="border:1px solid var(--border-dim);border-radius:var(--radius);padding:10px;gap:8px">
                            <div>
                                <span class="label text-uppercase text-bold text-dim" style="font-size:var(--text-xs);display:block;margin-bottom:4px">Routing</span>
                                <select id="fx-routing-select" class="modal-select" style="font-size:var(--text-xs);padding:3px;width:100%"><option value="0">Series</option><option value="1">Parallel Pairs</option><option value="2">Series Chain</option><option value="3">Full Parallel</option><option value="4">Dual Series Parallel</option><option value="5">Series Split Mid</option><option value="6">Parallel Pairs Series</option><option value="7">Series Chain + Parallel</option><option value="8">Parallel Front Series</option><option value="9">Series with Feedback</option></select>
                            </div>
                            <div>
                                <span class="label text-uppercase text-bold text-dim" style="font-size:var(--text-xs);display:block;margin-bottom:4px">Mode</span>
                                <div class="flex-row" style="gap:3px">
                                    <button class="btn btn-xs active" id="fx-mode-ins-btn" style="flex:1" data-ctrl-tooltip="Insert Mode — fully processed wet signal">INS</button>
                                    <button class="btn btn-xs" id="fx-mode-send-btn" style="flex:1" data-ctrl-tooltip="Send Mode — mix of dry and processed signal">SEND</button>
                                    <button class="btn btn-xs" id="fx-mode-bypass-btn" style="flex:1" data-ctrl-tooltip="Bypass Mode — signal passes unprocessed">BYP</button>
                                </div>
                                <div id="fx-send-level-area" class="flex-col items-center" style="margin-top:6px;gap:2px;display:none">
                                    <span class="label text-uppercase text-bold text-dim" style="font-size:6px;display:block">Send Lvl</span>
                                    <div class="ctrl-unit flex-col items-center" data-param="fx_send_level" style="width:100%">
                                        <div class="v-slider" id="fx-send-level-slider" style="height:36px">
                                            <div class="track"></div>
                                            <div class="handle" style="top:50%"></div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                            <div>
                                <span class="label text-uppercase text-bold text-dim" style="font-size:var(--text-xs);display:block;margin-bottom:4px">Edición Detallada</span>
                                <div style="font-size:var(--text-2xs);color:var(--text-faint);line-height:1.4">
                                    Haz clic en el bot&oacute;n &#9654; FACEPLATE de cualquier unidad para abrir el chasis fotorrealista de 19&Prime; con todos los par&aacute;metros dedicados del procesador.
                                </div>
                            </div>
                            <div id="fx-routing-diagram-container" style="margin-top:4px"></div>
                        </div>
                    </div>

                    </div>
                </div>
            </div>
        </div>
    `;
    }

    if (typeof window !== 'undefined') {
        window._buildFxModalTemplate = buildTemplate;
    }
})();
