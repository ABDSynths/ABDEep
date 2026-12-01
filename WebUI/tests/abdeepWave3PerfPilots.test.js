// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initAbdeepArpPilot, initAbdeepPolyPilot } from '../js/abdeep_live_hpf_pilot.js';
import { bindUnitKitSidePanel } from '../js/abdeep_live_sidepanel_bridge.js';

function makeBridge(initial = {}) {
  const parameterCache = { ...initial };
  const listeners = [];
  return {
    parameterCache,
    setParameter: vi.fn((id, val) => { parameterCache[id] = val; }),
    handleParameterChangeFromBackend: vi.fn((id, val) => {
      parameterCache[id] = val;
      listeners.forEach((fn) => fn(id, val));
    }),
    onParameterChanged: (fn) => { listeners.push(fn); },
    offParameterChanged: vi.fn(),
  };
}

describe('T5.5 Wave 3 (POLY & ARP/SEQ): Front Panels & Side-Panel Editors', () => {
  afterEach(() => {
    delete window.drawPanelGraphic;
    document.body.innerHTML = '';
  });

  it('mounts POLY front module with Detune hardware fader & tune SVG icon, and ARP/SEQ 2-fader front module', () => {
    const polyEl = document.createElement('div');
    polyEl.className = 'module';
    polyEl.id = 'poly-section';
    const arpEl = document.createElement('div');
    arpEl.className = 'module';
    arpEl.id = 'arp-section';
    document.body.append(polyEl, arpEl);

    const bridge = makeBridge({ unison_detune: 0.25, arp_rate: 0.5, arp_gate_time: 0.75 });
    const poly = initAbdeepPolyPilot(polyEl, { bridge });
    const arp = initAbdeepArpPilot(arpEl, { bridge });

    expect(polyEl.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(1);
    expect(polyEl.querySelector('#poly-edit-btn svg')).not.toBeNull();
    expect(polyEl.querySelector('.abd-kit-val')).toBeNull();

    bridge.handleParameterChangeFromBackend('unison_detune', 0.8);
    expect(parseFloat(polyEl.querySelector('.v-slider').getAttribute('aria-valuenow'))).toBeCloseTo(0.8, 2);

    expect(arpEl.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(2);
    expect(arpEl.querySelector('#arp-edit-btn')).toBeNull();
    expect(arpEl.querySelector('.abd-kit-card-title')?.textContent).toBe('Arp / Seq');

    bridge.handleParameterChangeFromBackend('arp_gate_time', 0.2);
    expect(parseFloat(arpEl.querySelector('[data-param-id="arpGateTime"] .v-slider').getAttribute('aria-valuenow'))).toBeCloseTo(0.2, 2);

    poly.destroy();
    arp.destroy();
  });

  it('mounts Polyphony & Unison side-panel with normalized voice_mode / priority / trigger & 4 drift faders', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, container);
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({
      voice_mode: 0, note_priority: 0, trigger_mode: 0,
      unison_detune: 0.1, voice_drift: 0.08, param_drift: 0.05, drift_rate: 0.25,
    });
    const session = bindUnitKitSidePanel('poly', container, titleEl, { bridge });

    expect(titleEl.innerText).toBe('Polyphony & Unison');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(4);
    expect(container.querySelectorAll('.abd-segmented__label')).toHaveLength(0);

    const voiceBtns = container.querySelectorAll('[data-param-id="voiceMode"] button.abd-segmented__segment');
    expect(voiceBtns).toHaveLength(13);
    expect(voiceBtns[0].classList.contains('is-active')).toBe(true);
    voiceBtns[6].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('voice_mode', 0.5);
    expect(voiceBtns[6].classList.contains('is-active')).toBe(true);

    const trigBtns = container.querySelectorAll('[data-param-id="triggerMode"] button');
    trigBtns[3].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('trigger_mode', 1);

    session.destroy();
  });

  it('mounts Arpeggiator Settings side-panel with 3 toggles, normalized selects & 3 faders', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, container);
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({
      arp_enable: 0, arp_hold: 0, arp_key_sync: 0, arp_clock_divider: 0.5,
      arp_velocity_gate: 0, arp_mode: 0, arp_pattern: 0, arp_octave: 0,
      arp_swing: 0.5, arp_rate: 0.5, arp_gate_time: 0.5,
    });
    const session = bindUnitKitSidePanel('arp', container, titleEl, { bridge });

    expect(titleEl.innerText).toBe('Arpeggiator Settings');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(3);
    expect(container.querySelectorAll('.abd-hw-toggle-btn')).toHaveLength(3);

    const arpBtn = container.querySelector('[data-param-id="arpEnable"] .abd-hw-toggle-btn');
    arpBtn.click();
    expect(bridge.setParameter).toHaveBeenCalledWith('arp_enable', 1);
    expect(arpBtn.classList.contains('is-active')).toBe(true);

    const patSelect = container.querySelector('[data-param-id="arpPattern"] select');
    patSelect.value = '32';
    patSelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(bridge.setParameter).toHaveBeenCalledWith('arp_pattern', 0.5);

    session.destroy();
  });

  it('mounts Glide & Voice Settings (PORTA) side-panel with standard .abd-select__field and 6 faders', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, container);
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({
      porta_mode: 0, note_priority: 0, trigger_mode: 0, global_portamento: 0.1,
      global_tune: 0.5, transpose: 0.5, porta_osc_bal: 0.5, pitch_bend_up: 0.08, pitch_bend_down: 0.08,
    });
    const session = bindUnitKitSidePanel('porta', container, titleEl, { bridge });

    expect(titleEl.innerText).toBe('Glide & Voice Settings');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(6);

    const modeBtns = container.querySelectorAll('[data-param-id="portaMode"] button.abd-segmented__segment');
    expect(modeBtns).toHaveLength(10);
    expect(modeBtns[0].classList.contains('is-active')).toBe(true);
    modeBtns[9].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('porta_mode', 1);
    expect(modeBtns[9].classList.contains('is-active')).toBe(true);

    session.destroy();
  });
});
