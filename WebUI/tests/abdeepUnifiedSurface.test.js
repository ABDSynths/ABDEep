// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAbdeepEngineBridge,
  mountAbdeepBlockDrawer,
  mountAbdeepUnifiedModMatrix,
  mountAbdeepUnifiedSurface,
} from '../js/abdeep_abyssmind_host.js';
import { createAbdeepDisplayHost, mountKitTrafficCounters } from '../js/abdeep_display_host.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ABDEep unified AbyssMind surface host adapter', () => {
  it('mounts the 7-module UnitKit v2 surface with vertical faders, 0 keyboards & APVTS translation', () => {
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

    const onOpenDrawer = vi.fn();
    const surface = mountAbdeepUnifiedSurface(host, { bridge: { setParameter }, onOpenDrawer });
    expect(host.querySelectorAll('.abyssmind-module-card')).toHaveLength(7);
    expect(host.querySelectorAll('.abd-kit-cell--fader').length).toBeGreaterThan(10);
    expect(host.querySelector('keyboard-section')).toBeNull();
    expect(host.querySelector('[data-shell="header"]')).toBeNull();

    host.querySelector('[data-block="osc"] [data-instance-id="osc2"]').click();
    host.querySelector('[data-block="osc"] [data-block-expand="osc"]').click();
    expect(onOpenDrawer).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'osc' }),
      expect.any(Object),
      expect.objectContaining({ id: 'osc2' }),
    );

    const drawerHost = document.createElement('div');
    host.appendChild(drawerHost);
    const [, , activeInst] = onOpenDrawer.mock.calls[0];
    const drawer = mountAbdeepBlockDrawer(drawerHost, { id: 'osc' }, activeInst, { setParameter });
    expect(drawer.specs).toContain('oscSync');
    expect(drawerHost.querySelector('[data-param-id="oscSync"]')).not.toBeNull();

    drawer.destroy();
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

  it('binds 7-state DisplayStateBus & shared TrafficCounters for ABDEep OLED console', () => {
    const host = document.createElement('div');
    const lcd = document.createElement('div');
    host.appendChild(lcd);
    document.body.appendChild(host);

    const disp = createAbdeepDisplayHost(lcd, { idleTitle: 'DM12 INIT', timeoutMs: null });
    expect(lcd.dataset.displayKind).toBe('idle');
    disp.bus.showParam('VCF', 'Cutoff', '4200 Hz');
    expect(lcd.querySelector('.lcd-label')?.textContent).toBe('VCF');
    expect(lcd.querySelector('strong')?.textContent).toBe('Cutoff');
    disp.bus.setMidiLearn(true, 'Cutoff');
    expect(lcd.dataset.displayKind).toBe('midi_learn');
    disp.bus.setMidiLearn(false);
    disp.bus.revertToIdle();
    expect(lcd.dataset.displayKind).toBe('idle');

    const counters = mountKitTrafficCounters(host);
    counters.update({ txBytes: 64, rxBytes: 291, nrpnCount: 4 });
    expect(host.querySelector('[data-counter="rx"]')?.textContent).toBe('291');
    disp.destroy();
  });
});
