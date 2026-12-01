/**
 * ABDEep -- js/abdeep_live_arp_bridge.js
 * Connects #programmer-arp-btn / <arp-modal> to shared GrooveArpeggiatorModal,
 * adapting controls strictly to dm12_hardware (classic) vs abyssmind_pro (extended).
 * Strictly < 150 lines. Zero emojis. ESLint clean.
 */

import '@abdsynths/shared/styles/components/groove-arpeggiator-modal.css';
import { ARP_CLOCK_DIVIDERS, GrooveArpeggiatorModal } from '@abdsynths/shared/components';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

const DM12_ARP_MOTIFS = [
  { id: 0, code: 'UP', name: 'Up', desc: 'Ascendente', descEn: 'Ascending' },
  { id: 1, code: 'DOWN', name: 'Down', desc: 'Descendente', descEn: 'Descending' },
  { id: 2, code: 'UP_DN', name: 'Up-Down', desc: 'Arriba y abajo', descEn: 'Up and down' },
  { id: 3, code: 'UP_INV', name: 'Up-Inv', desc: 'Arriba invertido', descEn: 'Up inverted' },
  { id: 4, code: 'DN_INV', name: 'Down-Inv', desc: 'Abajo invertido', descEn: 'Down inverted' },
  { id: 5, code: 'UD_INV', name: 'Up-Dn-Inv', desc: 'Arriba/abajo invertido', descEn: 'Up-down inverted' },
  { id: 6, code: 'UP_ALT', name: 'Up-Alt', desc: 'Ascendente alternado', descEn: 'Alternating up' },
  { id: 7, code: 'DN_ALT', name: 'Down-Alt', desc: 'Descendente alternado', descEn: 'Alternating down' },
  { id: 8, code: 'RANDOM', name: 'Random', desc: 'Orden aleatorio', descEn: 'Random order' },
  { id: 9, code: 'ORDER', name: 'As Played', desc: 'Según pulsación', descEn: 'As played order' },
  { id: 10, code: 'CHORD', name: 'Chord', desc: 'Acorde rítmico', descEn: 'Chord trigger' },
];

const DM12_RATES = ARP_CLOCK_DIVIDERS.map((d) => ({ id: d.label, label: d.label }));
const LATCH_CLASSIC = [{ id: 0, code: 'OFF', label: 'Off' }, { id: 1, code: 'HOLD', label: 'Hold' }];
const LATCH_EXTENDED = [...LATCH_CLASSIC, { id: 2, code: 'LATCH', label: 'Latch' }];

function readArpFromCache(cache = {}) {
  const num = (k, def = 0) => (cache[k] !== undefined ? Number(cache[k]) : def);
  const divIdx = Math.min(12, Math.max(0, Math.round(num('arp_clock_divider', 9 / 12) * 12)));
  return {
    enabled: num('arp_enable', 0) > 0.5,
    keySync: num('arp_key_sync', 0) > 0.5,
    velGate: Math.round(num('arp_velocity_gate', 0) * 2),
    motif: Math.min(10, Math.max(0, Math.round(num('arp_mode', 0) * 10))),
    pattern: Math.round(num('arp_pattern', 0) * 64),
    rate: ARP_CLOCK_DIVIDERS[divIdx]?.label || '1/16',
    octaves: Math.min(4, Math.max(1, Math.round(num('arp_octave', 0) * 3) + 1)),
    gate: Math.min(100, Math.max(10, Math.round(num('arp_gate_time', 0.8) * 100))),
    swing: Math.min(75, Math.max(50, Math.round(50 + num('arp_swing', 0) * 25))),
    latch: num('arp_hold', 0) > 0.5 ? 1 : 0,
  };
}

export function initAbdeepLiveArp(options = {}) {
  if (typeof document === 'undefined') { return null; }
  const resolveBridge = () => options.bridge || (typeof getBridge === 'function' ? getBridge() : null);

  const isAbyssMindMode = () => {
    if (options.appMode) { return options.appMode !== 'standard'; }
    const b = resolveBridge();
    const stored = typeof localStorage !== 'undefined' ? localStorage.getItem('abd-eep-operating-mode') : null;
    const fallback = window.appMode === 'standard' ? 'deepmind_hw_controller' : 'abyssmind_pro';
    const opMode = b?.getMode?.() || stored || fallback;
    if (window.ModelCapabilities?.resolveModel) {
      return window.ModelCapabilities.resolveModel(opMode) === 'abyssmind_pro';
    }
    return opMode === 'abyssmind_pro';
  };

  const buildModeOpts = () => {
    const ext = isAbyssMindMode();
    return {
      motifs: DM12_ARP_MOTIFS,
      rates: DM12_RATES,
      maxOctaves: 4,
      latchModes: ext ? LATCH_EXTENDED : LATCH_CLASSIC,
      showStepGrid: ext,
      showPatternSelects: true,
    };
  };

  const arp = new GrooveArpeggiatorModal({
    partIndex: 0,
    locale: 'en',
    stepCount: 32,
    ...buildModeOpts(),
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
        rate: () => {
          const idx = ARP_CLOCK_DIVIDERS.findIndex((d) => d.label === val);
          if (idx >= 0) { bridge.setParameter?.('arp_clock_divider', clamp01(idx / 12)); }
        },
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
    arp.setModeOptions(buildModeOpts());
    const cache = cacheOverride || resolveBridge()?.parameterCache || {};
    arp.syncPart(0, readArpFromCache(cache));
    return arp.state;
  };

  document.getElementById('app-operating-mode-select')?.addEventListener('change', () => syncFromBridge());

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
