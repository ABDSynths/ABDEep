/**
 * ABDEep -- js/abdeep_live_chord_bridge.js
 * Mounts shared ChordModal inside ABDEep side-panel CHORD & POLY_CHORD views.
 * Strictly < 105 lines. Zero emojis. ESLint clean.
 */

import '@abdsynths/shared/styles/components/chord-modal.css';
import { ChordModal, createDefaultPolyMap } from '@abdsynths/shared/components';

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function toSharedPolyMap(cacheMap) {
  if (!Array.isArray(cacheMap) || cacheMap.length < 12) { return createDefaultPolyMap(); }
  return cacheMap.slice(0, 12).map((e, i) => ({
    root: e?.rootKey ?? e?.root ?? i,
    type: e?.chordType ?? e?.type ?? 1,
  }));
}

export function initAbdeepLiveChord(options = {}) {
  if (typeof window === 'undefined') { return null; }
  const resolveBridge = () => options.bridge || (typeof getBridge === 'function' ? getBridge() : null);

  function mountInPanel(mode, container, titleEl) {
    if (!container) { return null; }
    if (titleEl) { titleEl.innerText = mode === 'poly' ? 'Poly Chord' : 'Chord Memory'; }
    container.replaceChildren();
    const b = resolveBridge();
    const cache = b?.parameterCache || {};

    const modal = new ChordModal({
      container,
      locale: 'en',
      initialState: {
        mode,
        chordEnabled: (cache['chord_enable'] || 0) > 0.5,
        polyEnabled: (cache['poly_chord_enable'] || 0) > 0.5,
        chordRoot: Math.round((cache['chord_key'] || 0) * 11),
        chordType: Math.round((cache['chord_type'] ?? (1 / 11)) * 11),
        polyMap: toSharedPolyMap(cache['poly_chord_map']),
      },
      onParamChange(key, val) {
        const br = resolveBridge();
        if (!br) { return; }
        if (key === 'chordEnabled') {
          br.setParameter?.('chord_enable', val ? 1 : 0);
          if (val) { br.setParameter?.('poly_chord_enable', 0); }
        } else if (key === 'polyEnabled') {
          br.setParameter?.('poly_chord_enable', val ? 1 : 0);
          if (val) { br.setParameter?.('chord_enable', 0); }
        } else if (key === 'chordRoot') {
          br.setParameter?.('chord_key', clamp01(val / 11));
        } else if (key === 'chordType') {
          br.setParameter?.('chord_type', clamp01(val / 11));
        }
      },
      onPolyChange(keyIdx, entry) {
        const br = resolveBridge();
        if (!br?.parameterCache) { return; }
        if (!Array.isArray(br.parameterCache['poly_chord_map'])) {
          br.parameterCache['poly_chord_map'] = toSharedPolyMap().map((m) => ({ rootKey: m.root, chordType: m.type }));
        }
        br.parameterCache['poly_chord_map'][keyIdx] = { rootKey: entry.root, chordType: entry.type };
      },
      onLoadFromHw() { resolveBridge()?.requestMidiDump?.(mode === 'poly' ? 'polychord' : 'chord'); },
      onSendToHw() {
        const br = resolveBridge();
        const pid = mode === 'poly' ? 'poly_chord_enable' : 'chord_enable';
        br?.sendWebMidiParameter?.(pid, br.parameterCache?.[pid] || 0);
      },
    });
    return modal;
  }

  window.bindPanelChordControls = (container, _state, titleEl) => mountInPanel('chord', container, titleEl);
  window.bindPanelPolyChordControls = (container, _state, titleEl) => mountInPanel('poly', container, titleEl);

  return { mountInPanel };
}

if (typeof document !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => initAbdeepLiveChord());
  } else {
    initAbdeepLiveChord();
  }
}
