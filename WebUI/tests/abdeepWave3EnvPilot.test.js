// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initAbdeepEnvPilot } from '../js/abdeep_live_hpf_pilot.js';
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

describe('T5.5 Wave 3 (ENVELOPES): VCA/VCF/MOD Switcher, Env Editors & Curves', () => {
  afterEach(() => {
    delete window.panelEditState;
    delete window.syncDetailPanelControls;
    delete window.drawPanelGraphic;
    document.body.innerHTML = '';
  });

  it('mounts ENVELOPES front card with VCA/VCF/MOD tabs (4 faders each) & syncs side-panel', () => {
    const envEl = document.createElement('div');
    envEl.className = 'module';
    envEl.id = 'env-section';
    document.body.appendChild(envEl);

    window.panelEditState = { currentPanelMode: 'ENV', panelActiveEnv: 1 };
    window.syncDetailPanelControls = vi.fn();
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({ env1_attack: 0.01, env2_decay: 0.3, env3_sustain: 0.8 });
    const env = initAbdeepEnvPilot(envEl, { bridge });

    expect(envEl.classList.contains('is-inst-fader-row')).toBe(true);
    expect(envEl.querySelector('#env-edit-btn svg')).not.toBeNull();
    const tabs = envEl.querySelectorAll('.abd-kit-inst-btn');
    expect(tabs).toHaveLength(3);
    expect([...tabs].map((b) => b.textContent.trim())).toEqual(['VCA', 'VCF', 'MOD']);
    expect(envEl.querySelectorAll('[data-instance-pane="env1"] .v-slider.abd-hw-fader')).toHaveLength(4);
    expect(envEl.querySelectorAll('[data-instance-pane="env2"] .v-slider.abd-hw-fader')).toHaveLength(4);
    expect(envEl.querySelectorAll('[data-instance-pane="env3"] .v-slider.abd-hw-fader')).toHaveLength(4);

    tabs[1].click();
    expect(window.panelEditState.panelActiveEnv).toBe(2);
    expect(window.syncDetailPanelControls).toHaveBeenCalledTimes(1);
    expect(window.drawPanelGraphic).toHaveBeenCalledTimes(1);

    tabs[2].click();
    expect(window.panelEditState.panelActiveEnv).toBe(3);

    env.destroy();
  });

  it('mounts VCA/VCF/MOD Env Editors with 8 faders & normalized Trigger Source segmented buttons', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, container);
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({
      env1_attack_curve: 0.5, env1_trigger_mode: 0,
      env2_decay_curve: 0.5, env2_trigger_mode: 0.25,
      env3_release_curve: 0.5, env3_trigger_mode: 0.5,
    });

    const s1 = bindUnitKitSidePanel('env1', container, titleEl, { bridge });
    expect(titleEl.innerText).toBe('VCA Env Editor');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(8);
    const trig1 = container.querySelectorAll('[data-param-id="env1TriggerMode"] button.abd-segmented__segment');
    expect(trig1).toHaveLength(5);
    expect([...trig1].map((b) => b.textContent.trim())).toEqual(['Key', 'LFO 1', 'LFO 2', 'Loop', 'Sequence']);
    trig1[3].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('env1_trigger_mode', 0.75);
    expect(window.drawPanelGraphic).toHaveBeenCalled();

    const s2 = bindUnitKitSidePanel('env2', container, titleEl, { bridge });
    expect(titleEl.innerText).toBe('VCF Env Editor');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(8);
    expect(container.querySelectorAll('[data-param-id="env2TriggerMode"] button.abd-segmented__segment')).toHaveLength(5);

    const s3 = bindUnitKitSidePanel('env3', container, titleEl, { bridge });
    expect(titleEl.innerText).toBe('MOD Env Editor');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(8);
    const trig3 = container.querySelectorAll('[data-param-id="env3TriggerMode"] button.abd-segmented__segment');
    expect(trig3).toHaveLength(5);
    trig3[4].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('env3_trigger_mode', 1);

    s3.destroy();
    s2.destroy();
    s1.destroy();
  });
});
