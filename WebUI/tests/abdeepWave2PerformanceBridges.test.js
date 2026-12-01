// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initAbdeepLiveArp } from '../js/abdeep_live_arp_bridge.js';
import { initAbdeepLiveSeq } from '../js/abdeep_live_seq_bridge.js';
import { initAbdeepLiveChord } from '../js/abdeep_live_chord_bridge.js';

describe('T5.5 Wave 2: ABDEep live Arp, Seq & Chord bridges', () => {
  const cleanups = [];

  afterEach(() => {
    while (cleanups.length) { cleanups.pop()?.destroy?.(); }
    document.body.innerHTML = '';
  });

  it('connects #programmer-arp-btn to shared GrooveArpeggiatorModal (32 steps + APVTS)', () => {
    const arpBtn = document.createElement('button');
    arpBtn.id = 'programmer-arp-btn';
    const legacy = document.createElement('div');
    legacy.id = 'arp-modal-backdrop';
    legacy.style.display = 'flex';
    document.body.append(arpBtn, legacy);

    const bridge = {
      parameterCache: { arp_enable: 1, arp_pattern: 4 / 64 },
      setParameter: vi.fn(),
      setArpPattern: vi.fn(),
    };
    const api = initAbdeepLiveArp({ bridge });
    cleanups.push(api);

    arpBtn.click();
    expect(legacy.style.display).toBe('none');
    expect(api.arp.isOpen()).toBe(true);
    expect(api.arp.state.enabled).toBe(true);
    expect(api.arp.state.pattern).toBe(4);

    api.arp.el.querySelector('[data-act="arp-step"][data-step="3"]').click();
    expect(bridge.setArpPattern).toHaveBeenCalled();

    api.arp.el.querySelector('[data-act="keySync"]').click();
    expect(bridge.setParameter).toHaveBeenCalledWith('arp_key_sync', 1);

    const rateSel = api.arp.el.querySelector('[data-act="rate"]');
    rateSel.value = '1/8';
    rateSel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(bridge.setParameter).toHaveBeenCalledWith('arp_clock_divider', 0.5);

    const classic = initAbdeepLiveArp({ bridge, appMode: 'standard' });
    cleanups.push(classic);
    expect(classic.arp.el.querySelectorAll('[data-act="arp-step"]')).toHaveLength(0);
    expect(classic.arp.el.querySelectorAll('[data-act="motif"]')).toHaveLength(11);
    expect(classic.arp.el.querySelectorAll('[data-act="latch"]')).toHaveLength(2);
    expect(classic.arp.el.querySelector('[data-act="pattern"]')).not.toBeNull();
  });

  it('connects <seq-modal> to shared ControlSequencerModal (32 bipolar steps DOM/Canvas)', () => {
    const backdrop = document.createElement('div');
    backdrop.id = 'seq-modal-backdrop';
    backdrop.innerHTML = '<div class="modal"><div class="modal-body"><div class="legacy-seq"></div></div></div>';
    document.body.appendChild(backdrop);

    const bridge = {
      parameterCache: { seq_enable: 1, seq_step_1: 1 },
      setParameter: vi.fn(),
    };
    const api = initAbdeepLiveSeq(backdrop, { bridge });
    cleanups.push(api);

    expect(backdrop.querySelector('.legacy-seq').style.display).toBe('none');
    expect(api.seq.state.enabled).toBe(true);
    expect(api.seq.state.steps[0]).toBe(127);

    const step2 = api.seq.el.querySelector('[data-act="seq-step"][data-step="1"]');
    step2.value = '-64';
    step2.dispatchEvent(new Event('input', { bubbles: true }));
    expect(bridge.setParameter).toHaveBeenCalledWith('seq_step_2', expect.closeTo(64 / 255, 4));
  });

  it('connects side-panel CHORD & POLY_CHORD to shared ChordModal with mutual exclusion', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('h3');
    document.body.append(titleEl, container);

    const bridge = {
      parameterCache: { chord_enable: 0, poly_chord_enable: 1, chord_key: 0 },
      setParameter: vi.fn(),
      requestMidiDump: vi.fn(),
      sendWebMidiParameter: vi.fn(),
    };
    initAbdeepLiveChord({ bridge });

    const chordInst = window.bindPanelChordControls(container, {}, titleEl);
    expect(titleEl.innerText).toBe('Chord Memory');
    container.querySelector('[data-act="toggle-chord"]').click();
    expect(bridge.setParameter).toHaveBeenCalledWith('chord_enable', 1);
    expect(bridge.setParameter).toHaveBeenCalledWith('poly_chord_enable', 0);
    chordInst.destroy();

    const polyInst = window.bindPanelPolyChordControls(container, {}, titleEl);
    expect(titleEl.innerText).toBe('Poly Chord');
    container.querySelector('[data-poly-key="4"]').click();
    container.querySelector('[data-poly-root="7"]').click();
    expect(bridge.parameterCache.poly_chord_map[4].rootKey).toBe(7);
    polyInst.destroy();
  });
});
