// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initAbdeepLfoPilot } from '../js/abdeep_live_hpf_pilot.js';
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

describe('T5.5 Wave 3 (LFO 1 & 2): Instance Switcher, Live Graphics & Extended Mode', () => {
  afterEach(() => {
    delete window.panelEditState;
    delete window.syncDetailPanelControls;
    delete window.drawPanelGraphic;
    delete window.buildTooltipParamMeta;
    document.body.innerHTML = '';
  });

  it('mounts LFO 1 & 2 front card with LFO 1 / LFO 2 tabs, tune SVG icon & side-panel sync', () => {
    const lfoEl = document.createElement('div');
    lfoEl.className = 'module';
    lfoEl.id = 'lfo-section';
    document.body.appendChild(lfoEl);

    window.panelEditState = { currentPanelMode: 'LFO', panelActiveLfo: 1 };
    window.syncDetailPanelControls = vi.fn();
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({ lfo1_rate: 0.5, lfo1_delay: 0.2, lfo2_rate: 0.3, lfo2_delay: 0.7 });
    const lfo = initAbdeepLfoPilot(lfoEl, { bridge });

    expect(lfoEl.classList.contains('is-inst-fader-row')).toBe(true);
    expect(lfoEl.querySelector('#lfo-edit-btn svg')).not.toBeNull();
    const tabs = lfoEl.querySelectorAll('.abd-kit-inst-btn');
    expect(tabs).toHaveLength(2);
    expect(tabs[0].classList.contains('is-active')).toBe(true);
    expect(lfoEl.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(4);

    tabs[1].click();
    expect(tabs[1].classList.contains('is-active')).toBe(true);
    expect(window.panelEditState.panelActiveLfo).toBe(2);
    expect(window.syncDetailPanelControls).toHaveBeenCalledTimes(1);
    expect(window.drawPanelGraphic).toHaveBeenCalledTimes(1);

    lfo.destroy();
  });

  it('mounts LFO 1 Editor side-panel with 7-shape segmented grid, reactive Extended Mode & live graphics', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, container);
    window.drawPanelGraphic = vi.fn();

    const bridge = makeBridge({
      lfo1_shape: 0, lfo1_rate: 0.4, lfo1_delay: 0, lfo1_slew: 0, lfo1_mono_mode: 0,
      lfo1_key_sync: 0, lfo1_arp_sync: 0, lfo1_ext_mode: 0, lfo1_tempo_sync: 0,
      lfo1_sync_div: 0.37, lfo1_keysync_mode: 0, lfo1_pulse25: 0, lfo1_polarity: 0, lfo1_depth: 1,
    });
    const session = bindUnitKitSidePanel('lfo1', container, titleEl, { bridge });

    expect(titleEl.innerText).toBe('LFO 1 Editor');
    const shapeBtns = container.querySelectorAll('[data-param-id="lfo1Shape"] button.abd-segmented__segment');
    expect(shapeBtns).toHaveLength(7);
    shapeBtns[3].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('lfo1_shape', 0.5);
    expect(window.drawPanelGraphic).toHaveBeenCalled();

    const findGroup = (h) => Array.from(container.querySelectorAll('.abdeep-sidepanel-group'))
      .find((g) => g.querySelector('.panel-section-title')?.textContent === h);

    const depthGrp = findGroup('LFO Depth');
    expect(depthGrp.hidden).toBe(true);

    const extBtn = container.querySelector('[data-param-id="lfo1ExtMode"] .abd-hw-toggle-btn');
    extBtn.click();
    expect(bridge.setParameter).toHaveBeenCalledWith('lfo1_ext_mode', 1);
    expect(depthGrp.hidden).toBe(false);

    session.destroy();
  });
});
