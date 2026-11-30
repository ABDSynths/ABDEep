/**
 * @component ProgrammerSection
 * @purpose Web Component para el módulo Programmer del control-grid
 * @classification UI Component
 * @complexity Medium
 */
(function () {
    const template = `        <div class="module flex-col items-center justify-between" id="programmer-section" style="flex:5.5;min-width:0;position:relative;height:100%;box-sizing:border-box;padding:8px 10px 10px 10px">
            <div class="module-header w-full flex-row justify-between items-center" style="padding:0 4px;margin-bottom:6px;box-sizing:border-box">
                <div class="flex-row items-center" style="gap:15px">
                    <span>Programmer</span>
                    <!-- Compact MIDI & NRPN Counters in Header -->
                    <div class="flex-row items-center" style="gap:10px;font-size:8px;font-family:'Share Tech Mono',monospace;color:var(--text-dim);opacity:0.85">
                        <span><span style="color:var(--accent-green);font-weight:bold">TX:</span> <span id="nrpn-tx-count">0</span>B</span>
                        <span><span style="color:var(--accent-blue);font-weight:bold">RX:</span> <span id="nrpn-rx-count">0</span>B</span>
                        <span><span style="color:var(--text-faint);font-weight:bold">NRPN:</span> <span id="nrpn-pkt-count">0</span></span>
                    </div>
                </div>
                <div class="voice-leds-container flex-row" style="gap:3px;align-items:center">
                    <span style="font-size:7px;color:var(--text-dim);margin-right:2px;font-family:'Share Tech Mono',monospace;font-weight:bold">VOICES:</span>
                    <div class="voice-led" id="voice-led-0" data-ctrl-tooltip="Voice 1 State">1</div>
                    <div class="voice-led" id="voice-led-1" data-ctrl-tooltip="Voice 2 State">2</div>
                    <div class="voice-led" id="voice-led-2" data-ctrl-tooltip="Voice 3 State">3</div>
                    <div class="voice-led" id="voice-led-3" data-ctrl-tooltip="Voice 4 State">4</div>
                    <div class="voice-led" id="voice-led-4" data-ctrl-tooltip="Voice 5 State">5</div>
                    <div class="voice-led" id="voice-led-5" data-ctrl-tooltip="Voice 6 State">6</div>
                    <div class="voice-led" id="voice-led-6" data-ctrl-tooltip="Voice 7 State">7</div>
                    <div class="voice-led" id="voice-led-7" data-ctrl-tooltip="Voice 8 State">8</div>
                    <div class="voice-led" id="voice-led-8" data-ctrl-tooltip="Voice 9 State">9</div>
                    <div class="voice-led" id="voice-led-9" data-ctrl-tooltip="Voice 10 State">10</div>
                    <div class="voice-led" id="voice-led-10" data-ctrl-tooltip="Voice 11 State">11</div>
                    <div class="voice-led" id="voice-led-11" data-ctrl-tooltip="Voice 12 State">12</div>
                </div>
            </div>
            
            <!-- BARRA SUPERIOR: Grupos de Navegación de Bancos y Presets -->
            <div class="programmer-quick-bar flex-row items-center justify-between" style="gap:10px;width:100%;height:30px;margin-bottom:8px">
                <!-- Grupo 1: Bancos (Verde) con BNK MANAGER -->
                <div class="quick-group flex-row items-center" style="flex:1;gap:4px;background:rgba(0,255,128,0.03);border:1px solid rgba(0,255,128,0.18);border-radius:var(--radius-xs, 4px);padding:2px 6px;height:100%;box-sizing:border-box">
                    <span style="font-size:8px;font-family:'Share Tech Mono',monospace;color:var(--accent-green);font-weight:bold;letter-spacing:0.5px">BANK:</span>
                    <button class="btn btn-xs btn-outline" id="programmer-bank-down-btn" data-accent="green" style="flex:1;height:22px;padding:0;font-size:9px" data-ctrl-tooltip="Scroll to previous bank">BANK DN</button>
                    <button class="btn btn-xs btn-outline" id="programmer-bank-up-btn" data-accent="green" style="flex:1;height:22px;padding:0;font-size:9px" data-ctrl-tooltip="Scroll to next bank">BANK UP</button>
                    <button class="btn btn-xs btn-outline" id="programmer-bank-mngr-btn" data-accent="green" style="flex:1.2;height:22px;padding:0;font-size:9px;font-weight:bold" data-ctrl-tooltip="Open Bank Manager">BNK MANAGER</button>
                </div>

                <!-- Grupo 2: Presets (Azul) con RND PTCH -->
                <div class="quick-group flex-row items-center" style="flex:1;gap:3px;background:rgba(0,195,255,0.03);border:1px solid rgba(0,195,255,0.18);border-radius:var(--radius-xs, 4px);padding:2px 4px;height:100%;box-sizing:border-box">
                    <span style="font-size:8px;font-family:'Share Tech Mono',monospace;color:var(--accent-blue);font-weight:bold;letter-spacing:0.5px">PATCH:</span>
                    <button class="btn btn-xs btn-outline" id="programmer-patch-down-btn" data-accent="blue" style="flex:0.75;height:22px;padding:0;font-size:9px" data-ctrl-tooltip="Select previous patch">PATCH DN</button>
                    <button class="btn btn-xs btn-outline" id="programmer-patch-up-btn" data-accent="blue" style="flex:0.75;height:22px;padding:0;font-size:9px" data-ctrl-tooltip="Select next patch">PATCH UP</button>
                    <div class="programmer-archetype-wrapper" title="Sound Archetype">
                        <span class="archetype-icon" style="display:inline-flex;align-items:center;color:var(--accent-blue);opacity:0.85" aria-hidden="true">
                            <svg viewBox="0 0 24 24" width="10" height="10" fill="currentColor"><path d="M12 2C12 8 8 12 2 12C8 12 12 16 12 22C12 16 16 12 22 12C16 12 12 8 12 2Z"/></svg>
                        </span>
                        <select id="random-archetype-select" class="programmer-archetype-select" aria-label="Sound Archetype">
                            <option value="any">ANY</option>
                            <option value="pad">PAD</option>
                            <option value="bass">BASS</option>
                            <option value="lead">LEAD</option>
                            <option value="brass">BRASS</option>
                            <option value="keys">KEYS</option>
                        </select>
                    </div>
                    <button class="btn btn-xs btn-outline" data-accent="red" id="random-preset-btn" style="flex:1;height:22px;padding:0;font-weight:bold;font-size:8.5px" data-ctrl-tooltip="Generate Random Patch">RND PTCH</button>
                </div>
            </div>
 
            <!-- CUERPO PRINCIPAL: Operaciones, Gran Pantalla LCD y Matriz de Funcionalidades -->
            <div class="programmer-layout flex-row" style="flex:1;width:100%;gap:10px;align-items:stretch;min-height:148px">
                <!-- Columna 1: Operaciones de Parche (Compare, Write, Global) -->
                <div class="programmer-left-buttons flex-col" style="gap:6px;width:68px;justify-content:space-between">
                    <button class="btn btn-sm btn-outline" data-accent="orange" id="programmer-compare-btn" style="flex:1;width:100%;padding:0;font-size:10px;font-weight:bold">Compare</button>
                    <button class="btn btn-sm btn-outline" data-accent="orange" id="programmer-write-btn" style="flex:1;width:100%;padding:0;font-size:10px;font-weight:bold">Write</button>
                    <button class="btn btn-sm btn-outline" data-accent="orange" id="programmer-global-btn" style="flex:1;width:100%;padding:0;font-size:10px;font-weight:bold">Global</button>
                </div>

                <!-- Columna 2: Pantalla LCD Central de Gran Tamaño -->
                <div class="lcd-screen" style="flex:0 0 255px;width:255px;height:100%;min-height:145px;position:relative;box-sizing:border-box">
                    <div id="lcd-glow-pulse"></div>
                    <div id="lcd-text" style="position:relative;z-index:1;width:100%">INITIAL PATCH</div>
                </div>

                <!-- Columna 3: Matriz 4x3 Agrupada Lógicamente por Funcionalidad -->
                <div class="nav-controls flex-col" style="flex:1;gap:6px;justify-content:space-between;min-height:145px">
                    <!-- Fila 1: Diagnóstico, Modulación y Efectos (SYSEX, OSC, MOD MATRIX, FX) -->
                    <div class="flex-row" style="gap:4px;width:100%;flex:1;align-items:stretch">
                        <button class="btn btn-sm btn-outline" id="programmer-sysex-open-btn" data-accent="pink" style="flex:1;padding:0;font-size:9.5px;font-weight:bold" data-ctrl-tooltip="Open Live SysEx Inspector (Ctrl+I)">SYSEX</button>
                        <button class="btn btn-sm btn-outline" id="programmer-osc-open-btn" data-accent="cyan" style="flex:1;padding:0;font-size:9.5px;font-weight:bold" data-ctrl-tooltip="Open Oscilloscope & Spectrum Analyzer (Ctrl+O)">OSC</button>
                        <button class="btn btn-sm btn-outline" data-accent="blue" id="programmer-mod-matrix-btn" style="flex:1;padding:0;font-size:9.5px" data-ctrl-tooltip="Modulation Matrix">MOD MATRIX</button>
                        <button class="btn btn-sm btn-outline" data-accent="blue" id="programmer-fx-btn" style="flex:1;padding:0;font-size:9.5px" data-ctrl-tooltip="FX Engine Editor">FX</button>
                    </div>

                    <!-- Fila 2: Motores de Performance (Arp, Seq, Chord, Poly Chr) -->
                    <div class="flex-row" style="gap:4px;width:100%;flex:1;align-items:stretch">
                        <button class="btn btn-sm btn-outline" data-accent="orange" id="programmer-arp-btn" style="flex:1;padding:0;font-size:9.5px" data-ctrl-tooltip="Arpeggiator Editor">Arp</button>
                        <button class="btn btn-sm btn-outline" data-accent="pink" id="programmer-seq-btn" style="flex:1;padding:0;font-size:9.5px" data-ctrl-tooltip="Control Sequencer Editor">Seq</button>
                        <button class="btn btn-sm btn-outline" id="programmer-chord-btn" data-accent="green" style="flex:1;padding:0;font-size:9.5px" data-ctrl-tooltip="Chord Memory">Chord</button>
                        <button class="btn btn-sm btn-outline" id="programmer-polychord-btn" data-accent="green" style="flex:1;padding:0;font-size:9.5px" data-ctrl-tooltip="Polyphonic Chord Mode">Poly Chr</button>
                    </div>

                    <!-- Fila 3: Sistema, MIDI y Hardware (MIDI LEARN, RESET, PANIC, REQUEST HW) -->
                    <div class="flex-row" style="gap:4px;width:100%;flex:1;align-items:stretch">
                        <button class="btn btn-sm btn-outline" data-accent="blue" id="programmer-midi-learn-btn" style="flex:1;padding:0;font-size:9.5px;font-weight:bold" data-ctrl-tooltip="MIDI Controller Learn">MIDI LEARN</button>
                        <button class="btn btn-sm btn-outline" id="nrpn-reset-btn" style="flex:1;padding:0;font-size:9.5px;font-weight:bold" data-ctrl-tooltip="Reset NRPN and MIDI traffic counters">Reset</button>
                        <button class="btn btn-sm btn-outline" data-accent="red" id="programmer-panic-btn" style="flex:1;padding:0;font-size:9.5px;font-weight:bold" data-ctrl-tooltip="Send All Notes Off / Panic — stops all sounding notes">PANIC</button>
                        <button class="btn btn-sm btn-outline" data-accent="orange" id="programmer-request-hw-btn" style="flex:1;padding:0;font-size:9.5px" data-ctrl-tooltip="Request edit buffer from hardware DeepMind 12 via SysEx dump">REQUEST HW</button>
                    </div>
                </div>
            </div>
        </div>
    `;

    class ProgrammerSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }

            // Registrar manejador para iluminar los 12 LEDs con las voces reales del DSP
            window._handleVoiceStates = (statesArray) => {
                if (Array.isArray(statesArray)) {
                    for (let i = 0; i < 12; ++i) {
                        const led = this.querySelector(`#voice-led-${i}`);
                        if (led) {
                            led.classList.toggle('active', !!statesArray[i]);
                        }
                    }
                }
            };
        }
    }
    customElements.define('programmer-section', ProgrammerSection);
})();
