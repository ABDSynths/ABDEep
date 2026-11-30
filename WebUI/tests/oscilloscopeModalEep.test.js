/**
 * @vitest-environment jsdom
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  OscilloscopeModal,
  getOscilloscopeModal,
  openOscilloscopeModal,
  closeOscilloscopeModal,
  toggleOscilloscopeModal,
  drawDeepMindFilterOverlay,
  DEEPMIND_SCOPE_TAPS,
} from '../js/oscilloscope_modal.js';

describe('OscilloscopeModal & DeepMind Scope Integration', () => {
  let modal;

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="synth-app">
        <header>
          <li id="menu-oscilloscope">Oscilloscope</li>
        </header>
        <button id="sysex-zoom-btn">ZOOM</button>
      </div>
    `;
    window.programmerDisplayToggle = { mode: 'scope' };
    window.getBridge = () => ({
      parameterCache: {
        vcf_cutoff: 0.5,
        vcf_resonance: 0.4,
        vcf_model: 0,
        vcf_pole_mode: 0,
      },
      on: vi.fn(),
      _lastAudioWaveform: new Array(128).fill(0.2),
    });
  });

  afterEach(() => {
    if (modal) {
      modal.destroy();
      modal = null;
    }
  });

  it('defines correct DeepMind audio taps', () => {
    expect(DEEPMIND_SCOPE_TAPS).toEqual([
      { id: 'master_out', name: 'Master Out' },
      { id: 'pre_fx', name: 'Pre FX' },
    ]);
  });

  it('instantiates OscilloscopeModal with floating mount and canonical enabled modes', () => {
    modal = new OscilloscopeModal();
    expect(modal.scope).toBeDefined();
    expect(modal.isOpen()).toBe(false);
    expect(modal.options.enabledModes).toContain('oscilloscope');
    expect(modal.options.enabledModes).toContain('spectrum');
    expect(modal.options.enabledModes).toContain('lissajous');
    expect(modal.options.enabledModes).toContain('phase');
    expect(modal.options.enabledModes).toContain('spectrogram');
  });

  it('opens, closes and toggles modal visibility', () => {
    modal = new OscilloscopeModal();
    expect(modal.isOpen()).toBe(false);

    modal.open('spectrum', 'single');
    expect(modal.isOpen()).toBe(true);
    expect(modal.scope.currentMode).toBe('spectrum');

    modal.close();
    expect(modal.isOpen()).toBe(false);

    modal.toggle('oscilloscope', 'dual');
    expect(modal.isOpen()).toBe(true);
  });

  it('renders filter overlay using VCF parameterCache metrics without throwing', () => {
    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      ellipse: vi.fn(),
      fillText: vi.fn(),
      setLineDash: vi.fn(),
      strokeStyle: '',
      lineWidth: 1,
      fillStyle: '',
      font: '',
      textAlign: '',
    };
    const metrics = {
      width: 400,
      height: 200,
      minFreq: 20.0,
      maxFreq: 20000.0,
      logMinFreq: Math.log10(20),
      logRange: Math.log10(20000) - Math.log10(20),
    };

    expect(() => drawDeepMindFilterOverlay(ctx, metrics)).not.toThrow();
    expect(ctx.save).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();
    expect(ctx.restore).toHaveBeenCalled();
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining('OTA LP 24dB'),
      expect.any(Number),
      expect.any(Number)
    );
  });

  it('handles Moog and MS-20 filter model overlays correctly', () => {
    window.getBridge = () => ({
      parameterCache: {
        vcf_cutoff: 0.75,
        vcf_resonance: 0.8,
        vcf_model: 1, // Moog
        vcf_moog_submode: 1, // BP
        vcf_pole_mode: 1, // 12dB
      },
    });

    const ctx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      ellipse: vi.fn(),
      fillText: vi.fn(),
      setLineDash: vi.fn(),
    };
    const metrics = { width: 300, height: 150 };

    expect(() => drawDeepMindFilterOverlay(ctx, metrics)).not.toThrow();
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining('Moog BP 12dB'),
      expect.any(Number),
      expect.any(Number)
    );
  });

  it('exposes window helpers and toggles on Ctrl+O', () => {
    const inst = getOscilloscopeModal();
    expect(window.getOscilloscopeModal).toBeTypeOf('function');
    expect(window.toggleOscilloscopeModal).toBeTypeOf('function');

    expect(inst.isOpen()).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', ctrlKey: true, bubbles: true }));
    expect(inst.isOpen()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', ctrlKey: true, bubbles: true }));
    expect(inst.isOpen()).toBe(false);
    inst.destroy();
  });

  it('toggles on #programmer-osc-open-btn click', () => {
    const inst = getOscilloscopeModal();
    const btn = document.createElement('button');
    btn.id = 'programmer-osc-open-btn';
    document.body.appendChild(btn);

    expect(inst.isOpen()).toBe(false);
    btn.click();
    expect(inst.isOpen()).toBe(true);
    btn.click();
    expect(inst.isOpen()).toBe(false);

    btn.remove();
    inst.destroy();
  });
});
