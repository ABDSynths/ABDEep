/**
 * ABDEep -- js/abdeep_live_arp_bridge.js
 * Connects #programmer-arp-btn / <arp-modal> to shared ABDShared GrooveArpeggiatorModal (32 steps, 64 patterns).
 * Strictly < 135 lines. Zero emojis. ESLint clean.
 */

import '@abdsynths/shared/styles/components/groove-arpeggiator-modal.css';
import { GrooveArpeggiatorModal } from '@abdsynths/shared/components';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function readArpFromCache(cache = {}) {
  const num = (k, def = 0) => (cache[k] !== undefined ? Number(cache[k]) : def);
  return {
    enabled: num('arp_enable', 0) > 0.5,
    keySync: num('arp_key_sync', 0) > 0.5,
    velGate: Math.round(num('arp_velocity_gate', 0) * 2),
    motif: Math.min(11, Math.max(0, Math.round(num('arp_mode', 0) * 10))),
    pattern: Math.round(num('arp_pattern', 0) * 64),
    octaves: Math.min(4, Math.max(1, Math.round(num('arp_octave', 0) * 3) + 1)),
    gate: Math.min(100, Math.max(10, Math.round(num('arp_gate_time', 0.8) * 100))),
    swing: Math.min(75, Math.max(50, Math.round(50 + num('arp_swing', 0) * 25))),
    latch: num('arp_hold', 0) > 0.5 ? 1 : 0,
  };
}

export function initAbdeepLiveArp(options = {}) {
  if (typeof document === 'undefined') { return null; }
  const resolveBridge = () => options.bridge || (typeof getBridge === 'function' ? getBridge() : null);

  const arp = new GrooveArpeggiatorModal({
    partIndex: 0,
    locale: 'en',
    stepCount: 32,
    showPatternEditor: true,
    onParamChange(_part, key, val) {
      const bridge = resolveBridge();
      if (!bridge) { return; }
      if (key === 'steps' && typeof bridge.setArpPattern === 'function') {
        bridge.setArpPattern(val);
        return;
      }
      const setters = {
        enabled: () => bridge.setParameter?.('arp_enable', val ? 1 : 0),
        keySync: () => bridge.setParameter?.('arp_key_sync', val ? 1 : 0),
        velGate: () => bridge.setParameter?.('arp_velocity_gate', clamp01(val / 2)),
        motif: () => bridge.setParameter?.('arp_mode', clamp01(Math.min(10, val) / 10)),
        pattern: () => bridge.setParameter?.('arp_pattern', clamp01(val / 64)),
        octaves: () => bridge.setParameter?.('arp_octave', clamp01((val - 1) / 3)),
        gate: () => bridge.setParameter?.('arp_gate_time', clamp01(val / 100)),
        swing: () => bridge.setParameter?.('arp_swing', clamp01((val - 50) / 25)),
        latch: () => bridge.setParameter?.('arp_hold', val > 0 ? 1 : 0),
      };
      setters[key]?.();
      if (window.abdeepDisplayHost?.bus) {
        window.abdeepDisplayHost.bus.showParam('ARPEGGIATOR', key.toUpperCase(), String(val), { origin: 'user' });
      }
    },
    onStepChange(_part, idx, val) {
      const b = resolveBridge();
      if (b && typeof b.setArpPattern === 'function') { b.setArpPattern(arp.state.steps); }
      window.abdeepDisplayHost?.bus.showParam('ARPEGGIATOR', `STEP ${idx + 1}`, val ? 'ON' : 'OFF', { origin: 'user' });
    },
    onReset() {
      const b = resolveBridge();
      b?.setParameter?.('arp_enable', 0);
      b?.setArpPattern?.(arp.state.steps);
    },
  });

  const syncFromBridge = (cacheOverride = null) => {
    const cache = cacheOverride || resolveBridge()?.parameterCache || {};
    arp.syncPart(0, readArpFromCache(cache));
    return arp.state;
  };

  const arpBtn = document.getElementById('programmer-arp-btn');
  if (arpBtn) {
    arpBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      const legacy = document.getElementById('arp-modal-backdrop');
      if (legacy) { legacy.style.display = 'none'; }
      syncFromBridge();
      arp.toggle(0);
    }, true);
  }

  return { arp, syncFromBridge, destroy: () => arp.destroy() };
}

if (typeof document !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  const boot = () => { initAbdeepLiveArp(); };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
}
