/**
 * ABDEep -- js/abdeep_unitkit.js
 * Canonical UnitKit integration & theme pair registration for DeepMind 12.
 */

import {
  HardwareButtonToggle,
  HardwareFader,
  UnitBindingScope,
  createKitCard,
  mountKitFader,
  mountKitSpecCell,
  registerUnitOverride,
} from '@abdsynths/shared/components/unit-kit';

export const ABDEEP_UNIT_ID = 'abdeep_standalone';
export const ABDEEP_THEME_PAIR = Object.freeze({ dark: 'deepmind', light: 'deepmind-light' });

registerUnitOverride(ABDEEP_UNIT_ID, {
  skin: 'vector',
  showKnobValue: false,
  showFaderValue: false,
  expandMode: 'drawer',
  instanceLayout: 'switcher',
  components: {
    slider: HardwareFader,
    hwSwitch: HardwareButtonToggle,
  },
  controlMap: {
    continuous: 'fader',
    boolean: 'hw-switch',
    toggle: 'hw-switch',
    choice: 'segmented',
    select: 'select',
    discrete: 'select',
  },
  faderSizes: { sm: 88, md: 125, lg: 156 },
});

export function createAbdeepBridge(bridgeOverride = null) {
  const resolve = () => bridgeOverride
    || (typeof window !== 'undefined' && typeof window.getBridge === 'function' ? window.getBridge() : null);

  return {
    setParam(key, val) {
      const b = resolve();
      if (b && typeof b.setParameter === 'function') { b.setParameter(key, val); }
    },
    beginGesture() {},
    endGesture() {},
  };
}

export function mountAbdeepFader(host, scope, paramId, spec = {}, options = {}) {
  const { bridge: bridgeOverride, ...restOpts } = options;
  return mountKitFader(
    host,
    scope,
    createAbdeepBridge(bridgeOverride),
    { ...spec, id: paramId, orientation: 'vertical' },
    { unitId: ABDEEP_UNIT_ID, orientation: 'vertical', ...restOpts },
  );
}

export { UnitBindingScope, createKitCard, mountKitSpecCell };

if (typeof window !== 'undefined') {
  window.ABDDeepUnitKit = {
    unitId: ABDEEP_UNIT_ID,
    themePair: ABDEEP_THEME_PAIR,
    mountAbdeepFader,
    mountKitSpecCell,
    createKitCard,
    UnitBindingScope,
  };
}
