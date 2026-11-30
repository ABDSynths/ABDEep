/**
 * OscilloscopeModal — Envoltura canónica del osciloscopio y analizador de espectro
 * universal (@abdsynths/shared/scope) para ABDEep.
 *
 * Características:
 *  - Osciloscopio estéreo multi-lane en tiempo real con trigger y detección de tono (Hz/nota).
 *  - Analizador FFT de espectro continuo (20 Hz - 20 kHz) con retención de picos (Peak-Hold).
 *  - Superposición analítica de la respuesta en frecuencia del filtro VCF (OTA, Moog, MS-20).
 *  - Vistas adicionales: Figuras de Lissajous (fase X-Y), correlador de fase y espectrograma.
 *  - Alimentación dual: WebAudio AnalyserNode (modo WASM) o tramas push (modo JUCE nativo).
 *  - Ventana flotante arrastrable, redimensionable con Freeze y exportación PNG (Snapshot).
 */

import { createScope } from '@abdsynths/shared/scope';

export const DEEPMIND_SCOPE_TAPS = [
  { id: 'master_out', name: 'Master Out' },
  { id: 'pre_fx',     name: 'Pre FX' },
];

let _instance = null;

/**
 * Calcula y dibuja la curva de respuesta analítica del filtro VCF de DeepMind
 * sobre el canvas del espectro FFT usando las métricas logarítmicas de ABDScope.
 */
export function drawDeepMindFilterOverlay(ctx, metrics) {
  const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
  const cache = bridge ? bridge.parameterCache : null;
  if (!cache) return;

  const rawCutoff = cache['vcf_cutoff'];
  if (rawCutoff === undefined || rawCutoff === null) return;
  const vcfCutoff = Math.max(0, Math.min(1, rawCutoff));
  const vcfRes = cache['vcf_resonance'] !== undefined ? Math.max(0, Math.min(1, cache['vcf_resonance'])) : 0;
  const vcfModel = cache['vcf_model'] !== undefined ? Math.round(cache['vcf_model']) : 0;

  let filterType = 0; // 0=LP, 1=BP, 2=HP
  let filterName = 'OTA LP';
  if (vcfModel === 0) {
    filterType = 0;
    filterName = 'OTA LP';
  } else if (vcfModel === 1) {
    const moogSub = cache['vcf_moog_submode'] !== undefined ? Math.round(cache['vcf_moog_submode']) : 0;
    filterType = moogSub;
    filterName = 'Moog ' + (moogSub === 0 ? 'LP' : moogSub === 1 ? 'BP' : 'HP');
  } else if (vcfModel === 2) {
    const korgSub = cache['vcf_korg_submode'] !== undefined ? Math.round(cache['vcf_korg_submode']) : 0;
    filterType = korgSub === 0 ? 0 : 2;
    filterName = 'MS-20 ' + (korgSub === 0 ? 'LP' : 'HP');
  }

  const poleMode = cache['vcf_pole_mode'] !== undefined ? Math.round(cache['vcf_pole_mode']) : 0;
  if (filterName) {
    filterName += ' ' + (poleMode === 0 ? '24dB' : '12dB');
  }

  const cutoffHz = 20 * Math.pow(1000, vcfCutoff);
  const w = metrics.width;
  const h = metrics.height;
  const minFreq = metrics.minFreq || 20.0;
  const maxFreq = metrics.maxFreq || 20000.0;
  const logMin = metrics.logMinFreq ?? Math.log10(minFreq);
  const logRange = metrics.logRange ?? (Math.log10(maxFreq) - logMin);

  const normX = (Math.log10(Math.max(minFreq, Math.min(maxFreq, cutoffHz))) - logMin) / logRange;
  const cutoffX = Math.round(normX * w);

  ctx.save();

  // Línea discontinua de frecuencia de corte
  ctx.strokeStyle = 'rgba(255, 153, 0, 0.75)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(cutoffX, 0);
  ctx.lineTo(cutoffX, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Curva de atenuación analítica
  ctx.strokeStyle = 'rgba(255, 204, 0, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();

  const steps = 70;
  for (let si = 0; si <= steps; si++) {
    const t = si / steps;
    const x = t * w;
    const freqHz = Math.pow(10, logMin + t * logRange);
    let response = 1.0;

    if (typeof window._calcFilterResponseLocal === 'function') {
      response = window._calcFilterResponseLocal(freqHz, cutoffHz, vcfRes, filterType, poleMode);
    } else {
      // Fallback analítico si no está cargada la función local
      const ratio = freqHz / cutoffHz;
      const order = poleMode === 0 ? 4 : 2;
      response = 1.0 / Math.sqrt(1 + Math.pow(ratio, 2 * order));
    }

    const y = h - (response * (h * 0.82) + (h * 0.08));
    if (si === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Resonancia (pico visual en corte)
  if (vcfRes > 0.05) {
    const peakH = Math.min(h * 0.4, 4 + vcfRes * 25);
    ctx.fillStyle = 'rgba(255, 153, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cutoffX, Math.max(8, h * 0.25), Math.max(3, 8 + vcfRes * 18), peakH, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rótulo del filtro
  ctx.fillStyle = 'rgba(255, 204, 0, 0.9)';
  ctx.font = '9px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  const freqLabel = cutoffHz < 1000 ? Math.round(cutoffHz) + 'Hz' : (cutoffHz / 1000).toFixed(1) + 'kHz';
  ctx.fillText(`${filterName} · ${freqLabel}`, Math.max(8, Math.min(w - 140, cutoffX + 4)), 16);

  ctx.restore();
}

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

    // Conectar escucha nativa JUCE si el puente emite 'scopeFrame'
    const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
    if (bridge && typeof bridge.on === 'function') {
      this._unsubscribeScopeFrame = bridge.on('scopeFrame', (frame) => {
        if (frame && this._isOpen && this.scope) {
          this.scope.pushFrame(frame);
        }
      });
    }

    // Iniciar poller para Web Audio / polling nativo cuando esté abierto
    this._checkAudioSource();
  }

  _checkAudioSource() {
    // 1. Web Audio (modo WASM / Web)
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

    // 2. Fallback polling nativo si JUCE no emite por push
    if (!this.analyser && !this._pollTimer) {
      this._pollTimer = setInterval(() => {
        if (!this._isOpen || !this.scope) return;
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
    if (!this.scope) this._initScope();
    this._isOpen = true;
    if (mode) this.scope.setMode(mode);
    if (layout) this.scope.setLayout(layout);
    this.scope.open();
    this._checkAudioSource();
  }

  close() {
    if (!this.scope) return;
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

export function getOscilloscopeModal() {
  if (!_instance) {
    _instance = new OscilloscopeModal();
  }
  return _instance;
}

export function openOscilloscopeModal(mode, layout) {
  getOscilloscopeModal().open(mode, layout);
}

export function closeOscilloscopeModal() {
  if (_instance) _instance.close();
}

export function toggleOscilloscopeModal(mode, layout) {
  getOscilloscopeModal().toggle(mode, layout);
}

// Exposición global en window
if (typeof window !== 'undefined') {
  Object.assign(window, {
    OscilloscopeModal,
    getOscilloscopeModal,
    openOscilloscopeModal,
    closeOscilloscopeModal,
    toggleOscilloscopeModal,
    drawDeepMindFilterOverlay,
  });

  // Atajos de teclado (Ctrl+O)
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 'O')) {
      e.preventDefault();
      toggleOscilloscopeModal();
    }
  });

  // Delegación de clic para el botón OSC en el Programmer
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest('#programmer-osc-open-btn')) {
      e.preventDefault();
      toggleOscilloscopeModal();
    }
  });
}
