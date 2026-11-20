/**
 * @purpose WasmBridge Manager: mode management, capabilities and UI state sync.
 * Audio/Worklet/Synth runtime methods & DOM gesture handlers -> wasm_bridge_runtime.js
 */

(function() {
    'use strict';

    class WasmBridge {
        constructor() {
            this.audioCtx = null;
            this.masterGain = null;
            this.analyser = null;
            this.workletNode = null;
            this.isAudioStarted = false;
            this._isInitializing = false;
            this.isWasmActive = false;
            this.currentMode = localStorage.getItem('abd-eep-operating-mode') || 'abyssmind_pro';
            this.activeVoices = {};
            this._scopeLoopId = null;
            // Fase 5 (§1.1): capabilities del modelo vigente (dm12_hardware | abyssmind_pro).
            this.capabilities = this._resolveCapabilities(this.currentMode);
        }

        /** Resuelve las ModelCapabilities para un modo (null si el módulo no está cargado). */
        _resolveCapabilities(mode) {
            if (typeof window !== 'undefined' && window.ModelCapabilities
                    && typeof window.ModelCapabilities.getCapabilitiesForMode === 'function') {
                return window.ModelCapabilities.getCapabilitiesForMode(mode);
            }
            return null;
        }

        /** Devuelve las capabilities del modelo vigente (objeto congelado o null). */
        getCapabilities() {
            return this.capabilities;
        }

        /** Índice ModelCapabilities del modo (0=dm12_hardware, 1=abyssmind_pro). */
        _modelIndexForMode(mode) {
            if (typeof window !== 'undefined' && window.ModelCapabilities
                    && typeof window.ModelCapabilities.resolveModel === 'function') {
                return window.ModelCapabilities.resolveModel(mode) === 'dm12_hardware' ? 0 : 1;
            }
            return (mode === 'abyssmind_pro') ? 1 : 0;
        }

        getMode() {
            return this.currentMode;
        }

        setMode(newMode) {
            if (!['deepmind_hw_controller', 'deepmind_web_standalone', 'abyssmind_pro'].includes(newMode)) {
                newMode = 'abyssmind_pro';
            }
            this.currentMode = newMode;
            this.capabilities = this._resolveCapabilities(newMode);
            localStorage.setItem('abd-eep-operating-mode', newMode);
            window.appMode = (newMode === 'deepmind_hw_controller') ? 'standard' : 'advanced';
            localStorage.setItem('abd-eep-app-mode', window.appMode);

            if (this.workletNode && this.workletNode.port) {
                this.workletNode.port.postMessage({ type: 'set_model', model: this._modelIndexForMode(newMode) });
            }

            if (typeof window.refreshModMatrixSlots === 'function') {
                window.refreshModMatrixSlots();
            }
            if (typeof window.refreshFxTypeOptions === 'function') {
                window.refreshFxTypeOptions();
            }

            this._updateModeUI();
        }

        _isNativeJuceHost() {
            return Boolean(
                (typeof window !== 'undefined' && window.__JUCE__ && window.__JUCE__.backend)
                || (typeof getBridge === 'function' && getBridge() && getBridge().isJuce)
            );
        }

        _updateModeUI() {
            const isJuce = this._isNativeJuceHost();
            if (isJuce && this.currentMode === 'deepmind_web_standalone') {
                this.currentMode = 'abyssmind_pro';
            }

            const selector = document.getElementById('app-operating-mode-select');
            if (selector) {
                selector.value = this.currentMode;
                if (typeof selector.querySelector === 'function') {
                    const standaloneOpt = selector.querySelector('option[value="deepmind_web_standalone"]');
                    if (standaloneOpt) {
                        standaloneOpt.hidden = isJuce;
                        standaloneOpt.disabled = isJuce;
                    }
                }
            }

            const menuMap = {
                'menu-mode-abyssmind': 'abyssmind_pro',
                'menu-mode-standalone': 'deepmind_web_standalone',
                'menu-mode-controller': 'deepmind_hw_controller'
            };
            for (const [id, modeVal] of Object.entries(menuMap)) {
                const el = document.getElementById(id);
                if (el) {
                    el.classList.toggle('is-active', this.currentMode === modeVal);
                    if (id === 'menu-mode-standalone' && el.style) {
                        el.style.display = isJuce ? 'none' : '';
                    }
                }
            }

            const audioBtn = document.getElementById('wasm-audio-toggle-btn');
            if (audioBtn && audioBtn.style) {
                audioBtn.style.display = (!isJuce && this.currentMode !== 'deepmind_hw_controller')
                    ? 'inline-flex'
                    : 'none';
            }
        }
    }

    window.WasmBridge = WasmBridge;
    window.wasmBridge = new WasmBridge();
})();
