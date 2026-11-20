/**
 * @purpose WasmBridge AudioContext/Worklet/Synth runtime methods and DOM wiring
 * extracted from wasm_bridge.js.
 * @depends wasm_bridge.js (window.WasmBridge, window.wasmBridge)
 */

(function() {
    'use strict';

    const WasmBridge = window.WasmBridge;
    if (!WasmBridge) {return;}

    Object.assign(WasmBridge.prototype, {
        initAudioContext() {
            return typeof window._wasmInitAudioContext === 'function'
                ? window._wasmInitAudioContext(this)
                : false;
        },

        _loadAudioWorklet() {
            if (typeof window._wasmLoadAudioWorklet === 'function') {
                return window._wasmLoadAudioWorklet(this);
            }
        },

        _startOscilloscopeLoop() {
            if (typeof window._wasmStartScopeLoop === 'function') {
                window._wasmStartScopeLoop(this);
            }
        },

        async getAudioOutputDevices() {
            return typeof window._wasmGetAudioOutputDevices === 'function'
                ? window._wasmGetAudioOutputDevices()
                : [];
        },

        async setAudioOutputDevice(deviceId) {
            return typeof window._wasmSetAudioOutputDevice === 'function'
                ? window._wasmSetAudioOutputDevice(this, deviceId)
                : false;
        },

        _updateAudioButtonUI(active) {
            if (typeof window._wasmUpdateAudioButtonUI === 'function') {
                window._wasmUpdateAudioButtonUI(active);
            }
        },

        noteOn(note, velocity) {
            if (velocity === undefined) {velocity = 0.8;}
            if (this.currentMode === 'deepmind_hw_controller') {return;}

            this.initAudioContext();
            if (!this.audioCtx || !this.masterGain) {return;}

            if (this.audioCtx.state === 'suspended') {
                this.audioCtx.resume().catch(function() {});
            }

            if (this.workletNode && this.workletNode.port) {
                this.workletNode.port.postMessage({ type: 'note_on', note: note, velocity: velocity });
            }

            if (this.isWasmActive) {return;}

            if (typeof window._wasmNoteOn === 'function') {
                window._wasmNoteOn(this, note, velocity);
            }
        },

        noteOff(note) {
            if (this.currentMode === 'deepmind_hw_controller') {return;}

            if (this.workletNode && this.workletNode.port) {
                this.workletNode.port.postMessage({ type: 'note_off', note: note });
            }

            if (this.isWasmActive) {return;}

            if (typeof window._wasmNoteOff === 'function') {
                window._wasmNoteOff(this, note);
            } else if (this.activeVoices[note]) {
                delete this.activeVoices[note];
            }
        },

        setParameter(paramId, value) {
            if (this.workletNode && this.workletNode.port) {
                this.workletNode.port.postMessage({ type: 'set_param', paramId: paramId, value: value });
            }
        },

        pitchBend(value) {
            if (this.workletNode && this.workletNode.port) {
                this.workletNode.port.postMessage({ type: 'pitch_bend', value: value });
            }
        },

        panic() {
            if (this.workletNode && this.workletNode.port) {
                this.workletNode.port.postMessage({ type: 'panic' });
            }
            const self = this;
            Object.keys(this.activeVoices).forEach(function(note) {
                self.noteOff(parseInt(note, 10));
            });
        }
    });

    const resumeAudioOnGesture = function() {
        if (typeof getBridge === 'function' && getBridge() && getBridge().isJuce) {
            return;
        }
        const bridge = window.wasmBridge;
        if (bridge) {
            if (!bridge.audioCtx) {
                bridge.initAudioContext();
            } else if (bridge.audioCtx.state === 'suspended') {
                bridge.audioCtx.resume().then(function() {
                    bridge._updateAudioButtonUI(true);
                }).catch(function() {});
            }
        }
    };

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('mousedown', resumeAudioOnGesture, { capture: true, passive: true });
        window.addEventListener('pointerdown', resumeAudioOnGesture, { capture: true, passive: true });
        window.addEventListener('touchstart', resumeAudioOnGesture, { capture: true, passive: true });
        window.addEventListener('keydown', resumeAudioOnGesture, { capture: true, passive: true });
        window.addEventListener('click', resumeAudioOnGesture, { capture: true, passive: true });
    }

    document.addEventListener('DOMContentLoaded', function() {
        window.wasmBridge._updateModeUI();

        const selector = document.getElementById('app-operating-mode-select');
        if (selector) {
            selector.addEventListener('change', function(e) {
                window.wasmBridge.setMode(e.target.value);
            });
        }

        const audioBtn = document.getElementById('wasm-audio-toggle-btn');
        if (audioBtn) {
            audioBtn.addEventListener('click', function(e) {
                e.stopPropagation();
                window.wasmBridge.initAudioContext();
            });
        }
    });
})();
