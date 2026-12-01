// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initAbdeepOscPilot } from '../js/abdeep_live_hpf_pilot.js';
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

describe('T5.5 Wave 3 (OSCILLATORS): Instance Switcher, OSC 1/2 Editors & Live Graphics', () => {
  afterEach(() => {
    delete window.panelEditState;
    delete window.syncDetailPanelControls;
    delete window.drawPanelGraphic;
    document.body.innerHTML = '';
  });

  it('mounts OSCILLATORS front card with OSC 1 (3 faders) & OSC 2 (5 faders) and syncs side-panel', () => {
    const oscEl = document.createElement('div');
    oscEl.className = 'module';
    oscEl.id = 'osc-section';
    document.body.appendChild(oscEl);

    window.panelEditState = { currentPanelMode: 'OSC', panelActiveOsc: 1 };
    window.syncDetailPanelControls = vi.fn();
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({ osc1_pitch_mod: 0, osc1_pwm_amount: 0.5, noise_level: 0.1, osc2_level: 0.45 });
    const osc = initAbdeepOscPilot(oscEl, { bridge });

    expect(oscEl.classList.contains('is-inst-fader-row')).toBe(true);
    expect(oscEl.querySelector('#osc-edit-btn svg')).not.toBeNull();
    const tabs = oscEl.querySelectorAll('.abd-kit-inst-btn');
    expect(tabs).toHaveLength(2);
    expect(oscEl.querySelectorAll('[data-instance-pane="osc1"] .v-slider.abd-hw-fader')).toHaveLength(3);
    expect(oscEl.querySelectorAll('[data-instance-pane="osc2"] .v-slider.abd-hw-fader')).toHaveLength(5);

    tabs[1].click();
    expect(window.panelEditState.panelActiveOsc).toBe(2);
    expect(window.syncDetailPanelControls).toHaveBeenCalledTimes(1);
    expect(window.drawPanelGraphic).toHaveBeenCalledTimes(1);

    osc.destroy();
  });

  it('mounts OSC 1 Editor & OSC 2 Editor side-panels with segmented grids, toggles & normalized APVTS', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, container);
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({
      osc1_saw_enable: 1, osc1_square_enable: 1, osc1_range: 0.5, osc1_pm_mode: 0,
      osc1_pm_source: 0, osc1_pwm_source: 0, osc_key_reset: 0,
      osc1_pitch_mod: 0, osc1_pwm_amount: 0.5, osc1_lfo_aftertouch: 0, osc1_lfo_modwheel: 0,
      osc2_range: 0.5, osc_sync_enable: 0, osc2_pm_source: 0, osc2_tpm_source: 0,
      osc2_pitch_mod: 0, osc2_tone_mod: 0, osc2_pitch: 0.5, osc2_level: 0.45,
      osc2_aftertouch_pitch: 0, osc2_modwheel_pitch: 0,
    });

    const s1 = bindUnitKitSidePanel('osc1', container, titleEl, { bridge });
    expect(titleEl.innerText).toBe('OSC 1 Editor');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(4);
    const pmBtns = container.querySelectorAll('[data-param-id="osc1PmSource"] button.abd-segmented__segment');
    expect(pmBtns).toHaveLength(7);
    pmBtns[3].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('osc1_pm_source', 0.5);
    expect(window.drawPanelGraphic).toHaveBeenCalled();

    const s2 = bindUnitKitSidePanel('osc2', container, titleEl, { bridge });
    expect(titleEl.innerText).toBe('OSC 2 Editor');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(6);
    const tpmBtns = container.querySelectorAll('[data-param-id="osc2TpmSource"] button.abd-segmented__segment');
    expect(tpmBtns).toHaveLength(6);
    tpmBtns[5].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('osc2_tpm_source', 1);

    s2.destroy();
    s1.destroy();
  });
});
