/** ABDEep -- js/abdeep_abyssmind_host.js
 * Bi-directional host adapter: DualMidiBridge + APVTS <-> @abdsynths/shared UnitKit v2. Strictly < 105 lines. */

import {
  ABYSSMIND_PARAM_SPECS,
  AbyssMindModMatrixView,
  createAbyssMindSynthSurface,
} from '@abdsynths/shared/components/synth-engines';
import {
  UnitBindingScope,
  evaluateWhen,
  mountKitSpecCell,
  resolveSpecKey,
  resolveUnitContext,
} from '@abdsynths/shared/components/unit-kit';
import { ABDEEP_UNIT_ID } from './abdeep_unitkit.js';
import {
  EXTRA_ABDEEP_STATE_KEYS,
  fromApvts,
  mapAbyssMindKeyToApvts,
  toApvts,
} from './abdeep_apvts_maps.js';

export { mapAbyssMindKeyToApvts };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const SPEC_DEFAULTS = new Map(ABYSSMIND_PARAM_SPECS.map((s) => [s.key, s.defaultValue ?? 0]));
const STATE_KEYS = [...new Set([...ABYSSMIND_PARAM_SPECS.map((s) => s.key), ...EXTRA_ABDEEP_STATE_KEYS])];

export function createAbdeepEngineBridge(bridgeOverride = null, storeOverride = null) {
  const resolveBridge = () => bridgeOverride
    || (typeof window !== 'undefined' && typeof window.getBridge === 'function' ? window.getBridge() : null);
  const resolveStore = () => storeOverride || (typeof window !== 'undefined' ? window.parameterStore : null);
  const readRaw = (apvtsKey) => resolveBridge()?.parameterCache?.[apvtsKey] ?? resolveStore()?.get?.(apvtsKey);

  return {
    getDescriptor: () => ({ typeId: 'abyssmind_synth', displayName: 'AbyssMind', supportsDrumMode: false, supportsBankArchives: false }),
    getParam: (key) => fromApvts(key, readRaw, SPEC_DEFAULTS),
    getState() {
      const out = {};
      for (const k of STATE_KEYS) { out[k] = fromApvts(k, readRaw, SPEC_DEFAULTS); }
      return out;
    },
    setParam(key, value) {
      const b = resolveBridge();
      if (!b || typeof b.setParameter !== 'function') { return; }
      const mapped = toApvts(key, value);
      if (!mapped) { return; }
      for (const [apvtsKey, norm] of Object.entries(mapped)) {
        b.setParameter(apvtsKey, norm);
        b.handleParameterChangeFromBackend?.(apvtsKey, norm);
      }
    },
    setModMatrixSlot(slotIdx, slot = {}) {
      const b = resolveBridge();
      if (!b || typeof b.setParameter !== 'function') { return; }
      const idx = Math.max(0, Math.min(7, Number(slotIdx) || 0)) + 1;
      b.setParameter(`mod_matrix_slot${idx}_src`, Number(slot.source) || 0);
      b.setParameter(`mod_matrix_slot${idx}_dest`, Number(slot.destination) || 0);
      b.setParameter(`mod_matrix_slot${idx}_depth`, clamp(((Number(slot.depth) || 0) + 128) / 255, 0, 1));
    },
    getPresetName: () => 'DeepMind Init',
    listFactoryPresets: () => ['DeepMind Init'],
  };
}

export function mountAbdeepUnifiedSurface(container, options = {}) {
  const { bridge, store, ...rest } = options;
  return createAbyssMindSynthSurface(container, createAbdeepEngineBridge(bridge, store), { unitId: ABDEEP_UNIT_ID, skin: 'vector', ...rest });
}

export function mountAbdeepUnifiedModMatrix(container, options = {}) {
  const { bridge, store, ...rest } = options;
  return new AbyssMindModMatrixView(container, createAbdeepEngineBridge(bridge, store), rest);
}

export function mountAbdeepBlockDrawer(container, blockSpec = {}, activeInstance = null, bridgeOverride = null, storeOverride = null, options = {}) {
  const engBridge = createAbdeepEngineBridge(bridgeOverride, storeOverride);
  const scope = new UnitBindingScope();
  const ctx = resolveUnitContext(ABDEEP_UNIT_ID, options);
  const specs = [...(activeInstance?.expanded || blockSpec.expanded || []), ...(blockSpec.sharedExpanded || [])];
  const cells = [];
  if (container) { container.replaceChildren(); }
  const evalAll = () => {
    const st = engBridge.getState();
    for (const c of cells) {
      const ok = evaluateWhen(c.spec.when, st);
      if (c.spec.whenMode === 'disable') { c.cell.classList.toggle('is-disabled', !ok); }
      else { c.cell.hidden = !ok; }
    }
  };
  for (const spec of specs) {
    const res = mountKitSpecCell(container, scope, engBridge, spec, { ...options, context: ctx, zone: 'expanded', onParamInput: () => evalAll() });
    if (spec.when && res?.cell) { cells.push({ spec, cell: res.cell }); }
  }
  scope.sync(engBridge.getState(), engBridge);
  evalAll();
  return { scope, specs: specs.map(resolveSpecKey), evaluateConditions: evalAll, destroy: () => { scope.destroy(); container?.replaceChildren(); } };
}

if (typeof window !== 'undefined') {
  window.ABDDeepUnitKit = { ...(window.ABDDeepUnitKit || {}), createAbdeepEngineBridge, mountAbdeepUnifiedSurface, mountAbdeepUnifiedModMatrix, mountAbdeepBlockDrawer };
}
