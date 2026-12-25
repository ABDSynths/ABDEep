// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getUnitOverride } from '@abdsynths/shared/components/unit-kit';
import {
  ABDEEP_THEME_PAIR,
  ABDEEP_UNIT_ID,
  UnitBindingScope,
  mountAbdeepFader,
} from '../js/abdeep_unitkit.js';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('ABDEep UnitKit integration', () => {
  it('registers abdeep_standalone override with deepmind theme pair', () => {
    const ov = getUnitOverride(ABDEEP_UNIT_ID);
    expect(ABDEEP_UNIT_ID).toBe('abdeep_standalone');
    expect(ov?.skin).toBe('vector');
    expect(ABDEEP_THEME_PAIR).toEqual({ dark: 'deepmind', light: 'deepmind-light' });
  });

  it('mounts a vertical fader bound to UnitBindingScope and forwards changes to DeepMind bridge', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const scope = new UnitBindingScope();
    const setParameter = vi.fn();

    const mounted = mountAbdeepFader(
      host,
      scope,
      'vcf_freq',
      { label: 'VCF FREQ', min: 0, max: 255, intStep: true, defaultValue: 128 },
      { bridge: { setParameter } },
    );

    expect(mounted.cell.dataset.paramId).toBe('vcf_freq');
    expect(mounted.cell.classList.contains('abd-kit-cell--fader')).toBe(true);
    expect(mounted.valEl).toBeNull();
    expect(mounted.control.value).toBeCloseTo(128 / 255, 4);

    scope.setParamVisual('vcf_freq', 200);
    expect(mounted.control.value).toBeCloseTo(200 / 255, 4);

    mounted.control.options.onChange?.(1);
    expect(setParameter).toHaveBeenCalledWith('vcf_freq', 255);

    scope.destroy();
  });
});
