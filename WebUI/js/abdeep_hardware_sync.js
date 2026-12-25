/**
 * ABDEep -- js/abdeep_hardware_sync.js
 * Shared hardware sync FSM installed into the ABDEep host/env.
 */

import { createHardwareSyncStore, SYNC_CONNECTION_STATES } from '@abdsynths/shared/utils/hardware-sync';

export { SYNC_CONNECTION_STATES };

export function createAbdeepHardwareSync(options = {}) {
  const env = options.env || (typeof window !== 'undefined' ? window : null);
  if (env?.hardwareSyncStore) { return env.hardwareSyncStore; }
  const store = createHardwareSyncStore({
    echoTtlMs: options.echoTtlMs,
    valueEpsilon: options.valueEpsilon,
    now: options.now,
  });
  if (env) {
    env.hardwareSyncStore = store;
    env.abdeepHardwareSync = store;
  }
  return store;
}

export function installAbdeepHardwareSync(env) {
  const target = env || (typeof window !== 'undefined' ? window : null);
  if (target?.hardwareSyncStore) { return target.hardwareSyncStore; }
  return createAbdeepHardwareSync({ env: target || undefined });
}

if (typeof window !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  installAbdeepHardwareSync(window);
}
