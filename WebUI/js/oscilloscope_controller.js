/**
 * ABD Eep — oscilloscope_controller.js
 * Clase OscilloscopeModal: envoltura del osciloscopio/analizador universal.
 * Extraído de oscilloscope_modal.js (B9c).
 */

import { createScope } from '@abdsynths/shared/scope';
import {
  DEEPMIND_SCOPE_TAPS,
  drawDeepMindFilterOverlay,
} from './oscilloscope_renderer.js';

export class OscilloscopeModal {
  constructor(options = {}) {
    this.options = {
      title: 'OSCILLOSCOPE & SPECTRUM',
      mountMode: 'floating',
      maxLanes: 3,
      layout: 'single',
      enabledModes: ['oscilloscope', 'spectrum', 'lissajous', 'phase', 'spectrogram'],
      availableTaps: DEEPMIND_SCOPE_TAPS,
      defaultMode: 'oscilloscope',
      showFreeze: true,
      showSnapshot: true,
      showVuMeters: true,
      ...options,
    };

    this.scope = null;
    this.analyser = null;
    this._audioCtx = null;
    this._isOpen = false;
    this._pollTimer = null;
    this._unsubscribeScopeFrame = null;

    this._initScope();
  }

  _initScope() {
    this.scope = createScope({
      ...this.options,
      renderOptions: {
        filterOverlay: drawDeepMindFilterOverlay,
      },
      onModeSelect: (mode) => {
        this.options.defaultMode = mode;
      },
    });

    const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
    if (bridge && typeof bridge.on === 'function') {
      this._unsubscribeScopeFrame = bridge.on('scopeFrame', (frame) => {
        if (frame && this._isOpen && this.scope) {
          this.scope.pushFrame(frame);
        }
      });
    }

    this._checkAudioSource();
  }

  _checkAudioSource() {
    const wasm = window.wasmBridge;
    const ctx = wasm?.audioContext || null;
    const master = wasm?.masterGain || null;

    if (ctx && master && !this.analyser && this.scope) {
      try {
        this._audioCtx = ctx;
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 2048;
        master.connect(this.analyser);
        this.scope.connectAnalyser(this.analyser, { sampleRate: ctx.sampleRate });
        return true;
      } catch (err) {
        console.warn('[OscilloscopeModal] Error conectando WebAudio analyser:', err);
      }
    }

    if (!this.analyser && !this._pollTimer) {
      this._pollTimer = setInterval(() => {
        if (!this._isOpen || !this.scope) {return;}
        const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
        if (bridge && Array.isArray(bridge._lastAudioWaveform) && bridge._lastAudioWaveform.length >= 64) {
          const raw = bridge._lastAudioWaveform;
          const timeL = new Float32Array(raw);
          const timeR = new Float32Array(raw);
          this.scope.pushFrame({
            signalType: 'audio',
            sampleRate: 44100,
            timeDataL: timeL,
            timeDataR: timeR,
            numSamples: timeL.length,
          });
        }
      }, 33); // ~30 fps
    }

    return false;
  }

  open(mode, layout) {
    if (!this.scope) {this._initScope();}
    this._isOpen = true;
    if (mode) {this.scope.setMode(mode);}
    if (layout) {this.scope.setLayout(layout);}
    this.scope.open();
    this._checkAudioSource();
  }

  close() {
    if (!this.scope) {return;}
    this._isOpen = false;
    this.scope.close();
  }

  toggle(mode, layout) {
    if (this._isOpen) {
      this.close();
    } else {
      this.open(mode, layout);
    }
  }

  isOpen() {
    return this._isOpen && (this.scope ? this.scope.isOpen : false);
  }

  destroy() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer);
      this._pollTimer = null;
    }
    if (typeof this._unsubscribeScopeFrame === 'function') {
      this._unsubscribeScopeFrame();
      this._unsubscribeScopeFrame = null;
    }
    if (this.analyser && this._audioCtx && window.wasmBridge?.masterGain) {
      try {
        window.wasmBridge.masterGain.disconnect(this.analyser);
      } catch (_) {}
    }
    this.analyser = null;
    if (this.scope) {
      this.scope.destroy();
      this.scope = null;
    }
    this._isOpen = false;
  }
}
