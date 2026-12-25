/**
 * ABD Eep -- fx_canonical_params.js
 * Canonical Parameter Dictionary for the DeepMind 12 hardware & boutique effects (ids 0..64).
 * Guarantees 100% 1:1 parity between rack knobs (P1..P12) and 19'' Faceplate modal controls.
 * Derived from docs/deepmind_fx.md and Source/DSP/FX/ C++ implementations.
 * Facade over fx_canonical_params_*.js modules (B9b).
 */

import { FX_CANONICAL_PARAMS_REVERB_A } from './fx_canonical_params_reverb_a.js';
import { FX_CANONICAL_PARAMS_REVERB_B } from './fx_canonical_params_reverb_b.js';
import { FX_CANONICAL_PARAMS_DELAY_A } from './fx_canonical_params_delay_a.js';
import { FX_CANONICAL_PARAMS_DELAY_B } from './fx_canonical_params_delay_b.js';
import { FX_CANONICAL_PARAMS_MOD } from './fx_canonical_params_mod.js';
import { FX_CANONICAL_PARAMS_DYN_EQ } from './fx_canonical_params_dyn_eq.js';
import { FX_CANONICAL_PARAMS_AMP_MISC } from './fx_canonical_params_amp_misc.js';
import { FX_CANONICAL_PARAMS_SHARED } from './fx_canonical_params_shared.js';

export const FX_CANONICAL_PARAMS = Object.freeze({
  ...FX_CANONICAL_PARAMS_REVERB_A,
  ...FX_CANONICAL_PARAMS_REVERB_B,
  ...FX_CANONICAL_PARAMS_DELAY_A,
  ...FX_CANONICAL_PARAMS_DELAY_B,
  ...FX_CANONICAL_PARAMS_MOD,
  ...FX_CANONICAL_PARAMS_DYN_EQ,
  ...FX_CANONICAL_PARAMS_AMP_MISC,
  ...FX_CANONICAL_PARAMS_SHARED,
});

export function getCanonicalParamsForEffect(typeId) {
  const numId = Number(typeId);
  const entry = FX_CANONICAL_PARAMS[numId];
  return entry && Array.isArray(entry.params) ? entry.params : [];
}

export function getCanonicalParamCount(typeId) {
  const numId = Number(typeId);
  const entry = FX_CANONICAL_PARAMS[numId];
  return entry ? entry.paramCount : 0;
}

if (typeof window !== 'undefined') {
  window.FX_CANONICAL_PARAMS = FX_CANONICAL_PARAMS;
  window.getCanonicalParamsForEffect = getCanonicalParamsForEffect;
  window.getCanonicalParamCount = getCanonicalParamCount;
}
