// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAbdeepEngineBridge,
  mountAbdeepUnifiedModMatrix,
  mountAbdeepUnifiedSurface,
} from '../js/abdeep_abyssmind_host.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ABDEep unified AbyssMind surface host adapter', () => {
  it('mounts the shared 7-module UnitKit surface with 0 embedded keyboards and translates physical keys to APVTS', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const setParameter = vi.fn();
    const bridge = createAbdeepEngineBridge({ setParameter });

    bridge.setParam('cutoffHz', 20000);
    expect(setParameter).toHaveBeenCalledWith('vcf_cutoff', 1);

    bridge.setParam('filterEnvOct', -2);
    expect(setParameter).toHaveBeenCalledWith('vcf_env_depth', 0.5);
    expect(setParameter).toHaveBeenCalledWith('vcf_env_polarity', 0);

    bridge.setParam('portaTime', 1000);
    expect(setParameter).toHaveBeenCalledWith('global_portamento', 0.5);

    bridge.setParam('attack', 2.5);
    expect(setParameter).toHaveBeenCalledWith('env1_attack', 0.25);

    bridge.setParam('level', -60);
    expect(setParameter).toHaveBeenCalledWith('vca_level', 0);

    const surface = mountAbdeepUnifiedSurface(host, { bridge: { setParameter } });
    expect(host.querySelectorAll('.abyssmind-module-card')).toHaveLength(11);
    expect(host.querySelectorAll('.abd-kit-cell--fader').length).toBeGreaterThan(10);
    expect(host.querySelector('keyboard-section')).toBeNull();
    expect(host.querySelector('[data-shell="header"]')).toBeNull();
    surface.destroy();
  });

  it('round-trips deep AbyssMind Edit parameters (vcaMode, oscSync, osc1PmMode, portaOscBal, vcfVoicingMode)', () => {
    const storeMap = new Map([
      ['vca_mode', 1], ['osc_sync_enable', 1], ['osc1_pm_mode', 1],
      ['porta_osc_bal', 0.5], ['vcf_voicing_mode', 1], ['lfo1_polarity', 1],
    ]);
    const setParameter = vi.fn((k, v) => storeMap.set(k, v));
    const store = { get: (k) => storeMap.get(k) };
    const bridge = createAbdeepEngineBridge({ setParameter }, store);

    expect(bridge.getParam('vcaMode')).toBe(1);
    expect(bridge.getParam('oscSync')).toBe(1);
    expect(bridge.getParam('osc1PmMode')).toBe(1);
    expect(bridge.getParam('vcfVoicingMode')).toBe(1);
    expect(bridge.getParam('lfo1Bipolar')).toBe(0);

    bridge.setParam('portaOscBal', 127);
    expect(setParameter).toHaveBeenCalledWith('porta_osc_bal', 1);
    bridge.setParam('lfo1Bipolar', 1);
    expect(setParameter).toHaveBeenCalledWith('lfo1_polarity', 0);
  });

  it('mounts the shared 8-bus Mod Matrix and routes slot changes to ABDEep mod_matrix_slotN parameters', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const setParameter = vi.fn();

    const modMatrix = mountAbdeepUnifiedModMatrix(host, { bridge: { setParameter } });
    expect(host.querySelectorAll('.abyssmind-mod-row')).toHaveLength(8);

    const src = host.querySelector('.abyssmind-mod-row[data-bus="0"] [data-field="source"]');
    src.value = '7';
    src.dispatchEvent(new Event('change', { bubbles: true }));

    expect(setParameter).toHaveBeenCalledWith('mod_matrix_slot1_src', 7);
    expect(setParameter).toHaveBeenCalledWith('mod_matrix_slot1_dest', 0);
    expect(setParameter).toHaveBeenCalledWith('mod_matrix_slot1_depth', expect.closeTo(128 / 255, 3));
    modMatrix.destroy();
  });
});
