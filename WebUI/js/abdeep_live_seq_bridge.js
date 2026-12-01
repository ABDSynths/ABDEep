/**
 * ABDEep -- js/abdeep_live_seq_bridge.js
 * Mounts shared ControlSequencerModal (32 bipolar steps DOM/Canvas) inside live <seq-modal>.
 * Strictly < 125 lines. Zero emojis. ESLint clean.
 */

import '@abdsynths/shared/styles/components/control-sequencer-modal.css';
import { ControlSequencerModal } from '@abdsynths/shared/components';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function readSeqFromCache(cache = {}) {
  const num = (k, def = 0) => (cache[k] !== undefined ? Number(cache[k]) : def);
  const steps = Array.from({ length: 32 }, (_, i) => {
    const raw = cache[`seq_step_${i + 1}`];
    if (raw === undefined || raw === null) { return 0; }
    return Math.max(-128, Math.min(127, Math.round((Number(raw) * 2 - 1) * 128)));
  });
  return {
    enabled: num('seq_enable', 0) > 0.5,
    clock: Math.min(15, Math.max(0, Math.round(num('seq_clock', 13 / 15) * 15))),
    length: Math.min(32, Math.max(2, Math.round(num('seq_length', 14 / 31) * 31) + 2)),
    keyLoop: Math.min(2, Math.max(0, Math.round(num('seq_key_loop', 0) * 2))),
    swing: Math.min(75, Math.max(50, Math.round(50 + num('seq_swing', 0) * 25))),
    slewRate: Math.min(255, Math.max(0, Math.round(num('seq_slew_rate', 0) * 255))),
    steps,
  };
}

export function initAbdeepLiveSeq(modalRootOverride = null, options = {}) {
  if (typeof document === 'undefined') { return null; }
  const backdrop = modalRootOverride || document.getElementById('seq-modal-backdrop');
  const body = backdrop?.querySelector('.modal-body');
  if (!body) { return null; }

  const resolveBridge = () => options.bridge || (typeof getBridge === 'function' ? getBridge() : null);

  for (const child of Array.from(body.children)) {
    if (!child.classList.contains('abdeep-shared-seq-host')) {
      child.style.display = 'none';
    }
  }

  let host = body.querySelector('.abdeep-shared-seq-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'abdeep-shared-seq-host';
    body.prepend(host);
  }

  const seq = new ControlSequencerModal({
    container: host,
    locale: 'en',
    maxSteps: 32,
    stepRange: { min: -128, max: 127, step: 1 },
    onParamChange(key, val) {
      const b = resolveBridge();
      if (!b || typeof b.setParameter !== 'function') { return; }
      const map = {
        enabled: () => b.setParameter('seq_enable', val ? 1 : 0),
        clock: () => b.setParameter('seq_clock', clamp01(val / 15)),
        length: () => b.setParameter('seq_length', clamp01((val - 2) / 31)),
        keyLoop: () => b.setParameter('seq_key_loop', clamp01(val / 2)),
        swing: () => b.setParameter('seq_swing', clamp01((val - 50) / 25)),
        slewRate: () => b.setParameter('seq_slew_rate', clamp01(val / 255)),
      };
      map[key]?.();
    },
    onStepChange(stepIdx, val) {
      const b = resolveBridge();
      b?.setParameter?.(`seq_step_${stepIdx + 1}`, clamp01((val + 128) / 255));
      window.abdeepDisplayHost?.bus.showParam('SEQUENCER', `STEP ${stepIdx + 1}`, String(val), { origin: 'user' });
    },
    onReset() {
      const b = resolveBridge();
      b?.setParameter?.('seq_enable', 0);
      for (let i = 1; i <= 32; i++) { b?.setParameter?.(`seq_step_${i}`, 128 / 255); }
    },
  });

  const syncFromBridge = (cacheOverride = null) => {
    const cache = cacheOverride || resolveBridge()?.parameterCache || {};
    seq.syncState(readSeqFromCache(cache));
    return seq.state;
  };

  const prevSync = typeof window.syncSeqModalUIFromState === 'function' ? window.syncSeqModalUIFromState : null;
  window.syncSeqModalUIFromState = function syncSeqWrapped() {
    if (prevSync) { prevSync(); }
    syncFromBridge();
  };

  document.getElementById('programmer-seq-btn')?.addEventListener('click', () => syncFromBridge());
  syncFromBridge();

  return { seq, host, syncFromBridge, destroy: () => { seq.destroy(); host.remove(); } };
}

if (typeof document !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  const boot = () => { initAbdeepLiveSeq(); };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
}
