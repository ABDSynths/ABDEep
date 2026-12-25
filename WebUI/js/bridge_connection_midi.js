// eslint-disable-next-line no-var
var Logger = globalThis.Logger || console;

/**
 * @purpose Web MIDI initialization and device management methods for DualMidiBridge (extracted from bridge-connection.js)
 * @classification Module/Connection/MIDI
 * @complexity High
 */

(function() {
    if (typeof DualMidiBridge === 'undefined') {
        Logger.warn('[Bridge-Connection-MIDI] DualMidiBridge not found — deferring...');
        return;
    }

    async function fetchGlobalDump(bridge, warnLabel, updateUi) {
        try {
            const globalDump = await bridge.requestMidiDump('global', 3000, 1);
            if (globalDump && globalDump.length >= 30) {
                bridge._parseGlobalDump(globalDump);
                if (updateUi && typeof window._updateSettingsHardwareInfo === 'function') {
                    window._updateSettingsHardwareInfo();
                }
            }
        } catch (e) {
            Logger.warn(warnLabel, e.message);
        }
    }

    function sendFramedSysex(midiOutput, header, packed, byteCount) {
        const msg = new Uint8Array(header.length + byteCount + 1);
        msg.set(header, 0);
        msg.set(packed.subarray(0, byteCount), header.length);
        msg[header.length + byteCount] = 0xF7;
        midiOutput.send(msg);
    }

    DualMidiBridge.prototype.initWebMidi = async function() {
        const shared = window.__abdSharedWebMidi;
        if (shared) {
            const ok = await shared.init();
            if (!ok) {
                Logger.warn('[WebMIDI] WebMidiService compartido no disponible o sin permiso SysEx.');
                return;
            }
            Logger.log('[WebMIDI] Acceso MIDI concedido vía ABDShared WebMidiService.');
            this.scanMidiDevices();
            shared.onDeviceChange(() => this.scanMidiDevices());
            setTimeout(async () => {
                const connected = await this.isConnected();
                this._connected = connected;
                this._updateConnectionUI();
                if (connected) { await fetchGlobalDump(this, '[Bridge] No se pudo obtener Global Dump inicial:', true); }
            }, 500);
            return;
        }
        if (!navigator.requestMIDIAccess) {
            Logger.error('[WebMIDI] Este navegador no soporta Web MIDI API.');
            return;
        }
        try {
            this.midiAccess = await navigator.requestMIDIAccess({ sysex: true });
            Logger.log('[WebMIDI] Acceso MIDI concedido.');
            this.scanMidiDevices();
            setTimeout(async () => {
                const connected = await this.isConnected();
                this._connected = connected;
                this._updateConnectionUI();
                if (connected) { await fetchGlobalDump(this, '[Bridge] No se pudo obtener Global Dump inicial:', true); }
            }, 500);
            this.midiAccess.onstatechange = () => this.scanMidiDevices();
        } catch (err) {
            const typed = (typeof globalThis.createTypedError === 'function')
                ? globalThis.createTypedError('midi', 'MIDI_NO_ACCESS', 'Error al acceder a los dispositivos MIDI: ' + (err && err.message ? err.message : err))
                : null;
            if (typed) { typed.cause = err; this._lastMidiError = typed; }
            Logger.error('[WebMIDI] Error al acceder a los dispositivos MIDI:', typed || err);
        }
    };

    DualMidiBridge.prototype.scanMidiDevices = function() {
        const shared = window.__abdSharedWebMidi;
        if (shared && shared.initialized) {
            shared.scanIntoBridge(this);
            if (this.midiOutput) { Logger.log(`[WebMIDI] Salida seleccionada: ${this.midiOutput.name}`); }
            if (this.midiInput) { Logger.log(`[WebMIDI] Entrada seleccionada: ${this.midiInput.name}`); }
            return;
        }
        if (this.midiInput) { this.midiInput.onmidimessage = null; }
        if (!this.midiAccess) { return; }
        this.midiOutput = this._selectMidiPort(this.midiAccess.outputs, 'output');
        this.midiInput = this._selectMidiPort(this.midiAccess.inputs, 'input');
        if (this.midiOutput) { Logger.log(`[WebMIDI] Salida seleccionada: ${this.midiOutput.name}`); }
        if (this.midiInput) {
            Logger.log(`[WebMIDI] Entrada seleccionada: ${this.midiInput.name}`);
            this.midiInput.onmidimessage = (msg) => this.handleIncomingMidi(msg);
        }
    };

    DualMidiBridge.prototype.resetMidiConnection = async function() {
        if (this.isJuce) { return true; }
        const shared = window.__abdSharedWebMidi;
        if (shared) {
            const ok = await shared.init();
            if (!ok) { return false; }
        } else if (!this.midiAccess) {
            try {
                this.midiAccess = await navigator.requestMIDIAccess({ sysex: true });
                this.midiAccess.onstatechange = () => this.scanMidiDevices();
            } catch (err) {
                Logger.error('[Bridge] Error al reinicializar MIDI Access:', err);
                return false;
            }
        }
        this._resetNrpnCache();
        this._resetNrpnCounters();
        const savedCh = localStorage.getItem('abd-eep-midi-channel');
        if (savedCh) {
            const parsed = parseInt(savedCh, 10);
            if (parsed >= 1 && parsed <= 16) { this.midiChannel = parsed; this._hardwareInfo.midiChannel = parsed; }
        }
        this.scanMidiDevices();
        const connected = await this.isConnected();
        this._connected = connected;
        this._updateConnectionUI();
        if (connected) {
            if (this.midiOutput) { this._hardwareInfo.connectionType = this._detectConnectionType(this.midiOutput.name); }
            await fetchGlobalDump(this, '[Bridge] No se pudo obtener Global Dump para versiones:', false);
        }
        return connected;
    };

    // startAutoReconnect extraído a bridge_connection_reconnect.js

    DualMidiBridge.prototype.sendWebMidiParameter = function(paramId, normalizedValue) {
        if (!this.midiOutput) { return; }

        if (paramId === 'chord_enable' || paramId === 'poly_chord_enable' || paramId === 'chord_key' || paramId === 'chord_type') {
            setTimeout(() => {
                if (paramId === 'poly_chord_enable') {
                    const polyNotes = this.parameterCache['poly_chord_notes'] || new Array(512).fill(0xFF);
                    const unpacked = new Uint8Array(512);
                    for (let i = 0; i < 512; i++) {
                        unpacked[i] = polyNotes[i] !== undefined ? polyNotes[i] : 0xFF;
                    }
                    const packed = new Uint8Array(592);
                    let readIdx = 0;
                    let writeIdx = 0;
                    while (readIdx < 512 && writeIdx < 592) {
                        let msbFlags = 0;
                        const startWriteIdx = writeIdx++;
                        for (let k = 1; k < 8; k++) {
                            let val = readIdx < 512 ? unpacked[readIdx++] : 0xFF;
                            if (val & 0x80) { msbFlags |= (1 << (k - 1)); val &= 0x7F; }
                            packed[startWriteIdx + k] = val;
                            writeIdx++;
                        }
                        packed[startWriteIdx] = msbFlags;
                    }
                    sendFramedSysex(this.midiOutput, [0xF0, 0x00, 0x20, 0x32, 0x20, 0x01, 0x1E, 0x06], packed, 592);
                    return;
                }
                const chordNotes = this.parameterCache['chord_notes'] || new Array(28).fill(0xFF);
                const unpacked = new Uint8Array(26);
                unpacked[0] = Math.round((this.parameterCache['chord_key'] || 0.0) * 11.0);
                unpacked[1] = Math.round((this.parameterCache['chord_type'] || 0.0) * 11.0);
                let noteIdx = 2;
                chordNotes.forEach((note) => {
                    if (note !== 0xFF && noteIdx < 26) { unpacked[noteIdx++] = note; }
                });
                while (noteIdx < 26) { unpacked[noteIdx++] = 0xFF; }
                if (typeof window.pack8to7 === 'function') {
                    sendFramedSysex(this.midiOutput, [0xF0, 0x00, 0x20, 0x32, 0x20, 0x01, 0x1C, 0x06], window.pack8to7(unpacked), 32);
                }
            }, 50);
            return;
        }

        const byteOffset = this.paramToByteOffset[paramId];
        if (byteOffset !== undefined) {
            // Parámetros virtuales del emulador (>=300, p.ej. fx_feedback_gain=304,
            // fx_send_level=305) NO tienen byte físico en el preset DM12 ni NRPN
            // legítimo; emitirlos aquí enviaría un NRPN corrupto a un parámetro
            // real del hardware (lsb=byteOffset-128 colisiona). Solo se aplican
            // en modo JUCE/WASM vía APVTS por paramId.
            if (byteOffset >= 300) { return; }
            this.sendNRPN(byteOffset, this._normalizedToRaw(byteOffset, normalizedValue));
            return;
        }

        const cc = this.paramToCC[paramId];
        if (cc !== undefined) {
            const statusByte = 0xB0 | (this.midiChannel - 1);
            this.midiOutput.send([statusByte, cc, Math.round(normalizedValue * 127)]);
        }
    };

    Logger.log('[Bridge] MIDI device module loaded');
})();
