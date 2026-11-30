/**
 * @component TopBar
 * @purpose Web Component para la barra de navegación superior (File/Edit/View, Operating Mode Selector & Web Audio Toggle)
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = `
        <header id="top-bar">
            <div class="menu-nav" role="menubar" aria-label="Main Menu">
                <div class="menu-item" tabindex="0" role="menuitem" aria-haspopup="true" aria-expanded="false">
                    File
                    <ul class="dropdown" role="menu">
                        <li id="menu-new-patch" role="menuitem" tabindex="-1">New Patch <span class="text-faint float-right">Ctrl+N</span></li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-bank-manager" role="menuitem" tabindex="-1" class="text-bold text-accent">Bank Manager...</li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-dump-midi" role="menuitem" tabindex="-1">MIDI Dump...</li>
                        <li id="menu-save" role="menuitem" tabindex="-1">Save Patch</li>
                        <li id="menu-save-as" role="menuitem" tabindex="-1">Save Patch As...</li>
                    </ul>
                </div>
                <div class="menu-item" tabindex="0" role="menuitem" aria-haspopup="true" aria-expanded="false">
                    Edit
                    <ul class="dropdown" role="menu">
                        <li id="menu-copy-preset" role="menuitem" tabindex="-1">Copy Preset <span class="text-faint float-right">Ctrl+C</span></li>
                        <li id="menu-paste-preset" role="menuitem" tabindex="-1">Paste Preset <span class="text-faint float-right">Ctrl+V</span></li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-undo" role="menuitem" tabindex="-1">Undo <span class="text-faint float-right">Ctrl+Z</span></li>
                        <li id="menu-redo" role="menuitem" tabindex="-1">Redo <span class="text-faint float-right">Ctrl+Y</span></li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-midi-learn" role="menuitem" tabindex="-1">MIDI Learn <span class="text-faint float-right">Ctrl+L</span></li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-properties" role="menuitem" tabindex="-1">Settings...</li>
                    </ul>
                </div>
                <div class="menu-item" tabindex="0" role="menuitem" aria-haspopup="true" aria-expanded="false">
                    Mode
                    <ul class="dropdown" role="menu">
                        <li class="text-faint" role="presentation" style="font-size:var(--text-sm);cursor:default;padding:4px 16px;text-transform:uppercase">Operating Mode</li>
                        <li id="menu-mode-abyssmind" role="menuitem" tabindex="-1"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><polygon points="9,1.5 3.5,9 8,9 7,14.5 12.5,7 8,7"/></svg> AbyssMind Pro (Web &amp; HW)</li>
                        <li id="menu-mode-standalone" role="menuitem" tabindex="-1"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="2" y="2.5" width="12" height="8.5" rx="1"/><line x1="5" y1="13.5" x2="11" y2="13.5"/></svg> DM12 Web Standalone (WASM)</li>
                        <li id="menu-mode-controller" role="menuitem" tabindex="-1"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><line x1="4" y1="2" x2="4" y2="14"/><line x1="8" y1="2" x2="8" y2="14"/><line x1="12" y1="2" x2="12" y2="14"/><circle cx="4" cy="6" r="1.5" fill="currentColor"/><circle cx="8" cy="10" r="1.5" fill="currentColor"/><circle cx="12" cy="5" r="1.5" fill="currentColor"/></svg> DM12 HW Controller</li>
                        <li class="divider" role="separator"></li>
                        <li class="text-faint" role="presentation" style="font-size:var(--text-sm);cursor:default;padding:4px 16px;text-transform:uppercase">Polyphony Mode</li>
                        <li id="menu-poly-poly" role="menuitem" tabindex="-1">Poly</li>
                        <li id="menu-poly-mono" role="menuitem" tabindex="-1">Mono</li>
                        <li id="menu-poly-unison2" role="menuitem" tabindex="-1">Unison-2</li>
                        <li id="menu-poly-unison3" role="menuitem" tabindex="-1">Unison-3</li>
                        <li id="menu-poly-unison4" role="menuitem" tabindex="-1">Unison-4</li>
                        <li id="menu-poly-unison6" role="menuitem" tabindex="-1">Unison-6</li>
                        <li id="menu-poly-unison12" role="menuitem" tabindex="-1">Unison-12</li>
                    </ul>
                </div>
                <div class="menu-item" tabindex="0" role="menuitem" aria-haspopup="true" aria-expanded="false">
                    View
                    <ul class="dropdown" role="menu">
                        <li class="text-faint" role="presentation" style="font-size:var(--text-sm);cursor:default;padding:4px 16px;text-transform:uppercase">Theme</li>
                        <li id="menu-theme-default" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-default);margin-right:8px;vertical-align:middle"></span>Default</li>
                        <li id="menu-theme-red" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-red);margin-right:8px;vertical-align:middle"></span>Fuego</li>
                        <li id="menu-theme-blue" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-blue);margin-right:8px;vertical-align:middle"></span>Océano</li>
                        <li id="menu-theme-green" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-green);margin-right:8px;vertical-align:middle"></span>Neón</li>
                        <li id="menu-theme-midnight" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-midnight);margin-right:8px;vertical-align:middle"></span>Midnight</li>
                        <li id="menu-theme-dark-v2" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-dark-v2);margin-right:8px;vertical-align:middle"></span>Dark V2</li>
                        <li id="menu-theme-light" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-light);margin-right:8px;vertical-align:middle"></span>Snow</li>
                        <li id="menu-theme-juno" role="menuitem" tabindex="-1" class="theme-option"><span class="theme-dot" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--theme-swatch-juno);margin-right:8px;vertical-align:middle"></span>Juno-106</li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-debug-unison" role="menuitem" tabindex="-1">Debug: Unison Stacking...</li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-calibration-lab" role="menuitem" tabindex="-1">Calibration Lab Diagnostics...</li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-sysex-inspector" role="menuitem" tabindex="-1">Live SysEx Inspector... <span class="text-faint float-right">Ctrl+I</span></li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-oscilloscope" role="menuitem" tabindex="-1">Oscilloscope &amp; Spectrum... <span class="text-faint float-right">Ctrl+O</span></li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-keyboard-shortcuts" role="menuitem" tabindex="-1">Keyboard Shortcuts <span class="text-faint float-right">?</span></li>
                    </ul>
                </div>
                <div class="menu-item" tabindex="0" role="menuitem" aria-haspopup="true" aria-expanded="false">
                    Help
                    <ul class="dropdown" role="menu">
                        <li id="menu-manual" role="menuitem" tabindex="-1">Documentation / User Guide <span class="text-faint float-right">F1</span></li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-check-updates" role="menuitem" tabindex="-1">Check for Updates...</li>
                        <li class="divider" role="separator"></li>
                        <li id="menu-about" role="menuitem" tabindex="-1">About ABD Eep...</li>
                    </ul>
                </div>
            </div>

            <div id="app-title-mini" style="font-weight:bold;margin-right:8px">ABD EEP CONTROLLER</div>

            <!-- Selector de Modo de Operación en Barra Superior -->
            <select id="app-operating-mode-select" aria-label="Operation Mode" class="topbar-mode-select" style="background:var(--bg-elevated);border:1px solid var(--border);color:var(--accent-blue);font-family:'Share Tech Mono',monospace;font-size:10px;padding:2px 8px;border-radius:var(--radius-xs);margin:0 6px;cursor:pointer;outline:none" data-ctrl-tooltip="Select Operation Mode">
                <option value="abyssmind_pro">AbyssMind Pro (Web &amp; HW)</option>
                <option value="deepmind_web_standalone">DM12 Web Standalone (WASM)</option>
                <option value="deepmind_hw_controller">DM12 HW Controller</option>
            </select>

            <!-- Botón de Activación de Audio Web -->
            <button id="wasm-audio-toggle-btn" class="topbar-audio-btn" style="display:inline-flex;align-items:center;gap:4px;background:var(--bg-elevated);border:1px solid var(--border);color:var(--text-secondary);font-family:'Share Tech Mono',monospace;font-size:9.5px;padding:2px 8px;border-radius:var(--radius-xs);margin:0 4px;cursor:pointer;transition:all 0.15s ease" data-ctrl-tooltip="Start WebAssembly synthesizer in browser">
                <svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><polygon points="3,6 6,6 10,3 10,13 6,10 3,10"/><path d="M12.5,5.5a4,4,0,0,1,0,5"/></svg> ACTIVATE WEB AUDIO
            </button>

            <!-- Controller overlay permanente -->
            <div id="ctrl-overlay">
                <div class="ctrl-overlay-item" data-ctrl="pb">
                    <span class="ctrl-overlay-label">PB</span>
                    <div class="ctrl-overlay-track">
                        <div class="ctrl-overlay-fill" id="ctrl-o-pb-fill" style="left:50%;width:0%"></div>
                        <div class="ctrl-overlay-center"></div>
                    </div>
                    <span class="ctrl-overlay-value" id="ctrl-o-pb-val">+0.00</span>
                </div>
                <div class="ctrl-overlay-item" data-ctrl="mw">
                    <span class="ctrl-overlay-label">MW</span>
                    <div class="ctrl-overlay-track ctrl-overlay-track-mono">
                        <div class="ctrl-overlay-fill" id="ctrl-o-mw-fill" style="width:0%"></div>
                    </div>
                    <span class="ctrl-overlay-value" id="ctrl-o-mw-val">0%</span>
                </div>
                <div class="ctrl-overlay-item" data-ctrl="at">
                    <span class="ctrl-overlay-label">AT</span>
                    <div class="ctrl-overlay-track ctrl-overlay-track-mono">
                        <div class="ctrl-overlay-fill" id="ctrl-o-at-fill" style="width:0%"></div>
                    </div>
                    <span class="ctrl-overlay-value" id="ctrl-o-at-val">0%</span>
                </div>
            </div>
            <div id="midi-activity-led" style="width:6px;height:6px;border-radius:50%;background:var(--accent-green);margin:0;opacity:0.15;flex-shrink:0;transition:opacity 0.05s linear, box-shadow 0.05s linear;box-shadow:none" data-ctrl-tooltip="MIDI Activity"></div>
            <button id="reconnect-hw-btn" style="display:none;font-size:8.5px;font-weight:bold;padding:1px 6px;border-radius:3px;border:1px solid var(--accent-red);background:color-mix(in srgb,var(--accent-red) 12%,transparent);color:var(--accent-red);cursor:pointer;margin:0 4px;height:16px;line-height:1;box-shadow:0 0 5px color-mix(in srgb,var(--accent-red) 20%,transparent);animation:heartbeat-pulse 1.2s infinite ease-in-out;flex-shrink:0" data-ctrl-tooltip="Hardware Synth disconnected. Click to re-connect.">RE-CONNECT HARDWARE</button>
            <div id="midi-connection-indicator" style="width:10px;height:10px;border-radius:50%;background:var(--color-danger);margin:0 6px 0 4px;transition:all 0.3s ease;box-shadow:0 0 4px var(--color-danger);flex-shrink:0" data-ctrl-tooltip="MIDI: Disconnected"></div>
        </header>
    `;

    function wireMenuKeyboard(root) {
        const tops = Array.from(root.querySelectorAll('.menu-item'));
        const closeAll = () => tops.forEach((m) => { m.classList.remove('is-open'); m.setAttribute('aria-expanded', 'false'); });
        const openMenu = (m, focusFirst) => {
            closeAll(); m.classList.add('is-open'); m.setAttribute('aria-expanded', 'true');
            const first = m.querySelector('.dropdown li[role="menuitem"]');
            if (focusFirst && first) { first.focus(); }
        };
        tops.forEach((item, idx) => {
            const subItems = Array.from(item.querySelectorAll('.dropdown li[role="menuitem"]'));
            item.addEventListener('keydown', (e) => {
                if (e.target !== item) { return; }
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') { e.preventDefault(); openMenu(item, true); }
                else if (e.key === 'ArrowRight') { e.preventDefault(); tops[(idx + 1) % tops.length].focus(); }
                else if (e.key === 'ArrowLeft') { e.preventDefault(); tops[(idx - 1 + tops.length) % tops.length].focus(); }
                else if (e.key === 'Escape') { closeAll(); }
            });
            subItems.forEach((li, sIdx) => li.addEventListener('keydown', (e) => {
                e.stopPropagation();
                if (e.key === 'ArrowDown') { e.preventDefault(); subItems[(sIdx + 1) % subItems.length].focus(); }
                else if (e.key === 'ArrowUp') { e.preventDefault(); subItems[(sIdx - 1 + subItems.length) % subItems.length].focus(); }
                else if (e.key === 'ArrowRight') { e.preventDefault(); openMenu(tops[(idx + 1) % tops.length], true); }
                else if (e.key === 'ArrowLeft') { e.preventDefault(); openMenu(tops[(idx - 1 + tops.length) % tops.length], true); }
                else if (e.key === 'Escape') { e.preventDefault(); closeAll(); item.focus(); }
                else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); li.click(); closeAll(); }
            }));
        });
        document.addEventListener('click', (e) => { if (!root.contains(e.target)) { closeAll(); } });
    }

    class TopBar extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) { this.innerHTML = template; wireMenuKeyboard(this); }
        }
    }
    customElements.define('top-bar', TopBar);
})();
