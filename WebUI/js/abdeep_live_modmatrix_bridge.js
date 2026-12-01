/**
 * ABDEep -- js/abdeep_live_modmatrix_bridge.js
 * Mounts shared ABDShared ModMatrix v2 (8/32 slots + List/Graph Bezier) inside live <mod-matrix-modal>.
 * Strictly < 155 lines. Zero emojis. ESLint clean.
 */

import '@abdsynths/shared/styles/components/mod-matrix.css';
import { ModMatrix } from '@abdsynths/shared/components';
import abdeepModContract from '@abdsynths/shared/contracts/abdeep_modulation_matrix.json';

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function readSlotFromCache(cache = {}, slotIndex) {
  const idx = slotIndex + 1;
  const s = cache[`mod_matrix_slot${idx}_src`];
  const d = cache[`mod_matrix_slot${idx}_dest`];
  const a = cache[`mod_matrix_slot${idx}_depth`];
  const source = Math.round((s !== undefined ? s : 0) * 22.0);
  const destination = Math.round((d !== undefined ? d : 0) * 129.0);
  let depth = 0;
  if (a !== undefined && a !== null && Math.abs(a - 0.5) >= 0.003 && Math.abs(a - 128 / 255) >= 0.002) {
    depth = Math.max(-128, Math.min(127, Math.round(a * 255.0 - 128.0)));
  }
  return { source, destination, depth };
}

export function initAbdeepLiveModMatrix(modalRootOverride = null, options = {}) {
  if (typeof document === 'undefined') { return null; }
  const backdrop = modalRootOverride || document.getElementById('modmatrix-modal-backdrop');
  const body = backdrop?.querySelector('.modal-body');
  if (!body) { return null; }

  const resolveBridge = () => options.bridge || (typeof getBridge === 'function' ? getBridge() : null);
  const resolveSlotCount = () => {
    if (options.appMode) { return options.appMode === 'standard' ? 8 : 32; }
    const b = resolveBridge();
    const storedOp = typeof localStorage !== 'undefined' ? localStorage.getItem('abd-eep-operating-mode') : null;
    const opMode = b?.getMode?.() || storedOp || (window.appMode === 'standard' ? 'deepmind_hw_controller' : 'abyssmind_pro');
    if (window.ModelCapabilities?.resolveModel) {
      return window.ModelCapabilities.resolveModel(opMode) === 'dm12_hardware' ? 8 : 32;
    }
    return opMode === 'abyssmind_pro' ? 32 : 8;
  };
  const slotCount = resolveSlotCount();

  const hideLegacy = () => {
    for (const sel of ['.modmatrix-controls-row', '#mod-block-banner', '.modmatrix-grid', '.modmatrix-canvas']) {
      const legacy = body.querySelector(sel);
      if (legacy) { legacy.style.display = 'none'; }
    }
  };
  hideLegacy();

  let host = body.querySelector('.abdeep-shared-modmatrix-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'abdeep-shared-modmatrix-host';
    body.prepend(host);
  }

  const routes = Array.from({ length: 32 }, () => ({ source: 0, destination: 0, depth: 0 }));

  const writeSlot = (slotIdx, route) => {
    routes[slotIdx] = { source: route.source, destination: route.destination, depth: route.depth };
    const bridge = resolveBridge();
    const idx = slotIdx + 1;
    if (bridge && typeof bridge.setParameter === 'function') {
      bridge.setParameter(`mod_matrix_slot${idx}_src`, clamp01(route.source / 22.0));
      bridge.setParameter(`mod_matrix_slot${idx}_dest`, clamp01(route.destination / 129.0));
      bridge.setParameter(`mod_matrix_slot${idx}_depth`, clamp01((Math.round(route.depth) + 128) / 255.0));
    }
    if (window.abdeepDisplayHost?.bus) {
      const sign = route.depth > 0 ? `+${route.depth}` : String(route.depth);
      window.abdeepDisplayHost.bus.showParam('MOD MATRIX', `SLOT ${idx}`, `Depth ${sign}`, { origin: 'user' });
    }
  };

  const matrix = new ModMatrix(host, {
    contract: {
      ...abdeepModContract,
      slots: slotCount,
      destinations: abdeepModContract.destinations || [],
    },
    slots: slotCount,
    visibleSlots: 8,
    editable: true,
    depthRange: { min: -128, max: 127, step: 1 },
    showGraphToggle: true,
    compact: true,
    locale: 'en',
    onRouteChange: writeSlot,
  });

  const syncFromBridge = (cacheOverride = null) => {
    hideLegacy();
    const targetSlots = resolveSlotCount();
    if (matrix.slotCount !== targetSlots) { matrix.setSlotCount(targetSlots); }
    const cache = cacheOverride || resolveBridge()?.parameterCache || {};
    for (let i = 0; i < targetSlots; i++) {
      routes[i] = readSlotFromCache(cache, i);
    }
    matrix.paint(routes.slice(0, targetSlots));
    return routes;
  };

  const prevSync = typeof window.syncModMatrixUIFromState === 'function' ? window.syncModMatrixUIFromState : null;
  window.syncModMatrixUIFromState = function syncWrapped() {
    if (prevSync) { prevSync(); }
    syncFromBridge();
  };
  const prevRefresh = typeof window.refreshModMatrixSlots === 'function' ? window.refreshModMatrixSlots : null;
  window.refreshModMatrixSlots = function refreshWrapped() {
    if (prevRefresh) { prevRefresh(); }
    syncFromBridge();
  };

  document.getElementById('programmer-mod-matrix-btn')?.addEventListener('click', () => {
    hideLegacy();
    syncFromBridge();
    if (typeof queueMicrotask === 'function') { queueMicrotask(hideLegacy); }
  });
  syncFromBridge();

  return {
    matrix,
    host,
    syncFromBridge,
    setLive: (contrib) => matrix.setLive(contrib),
    destroy() {
      matrix.destroy();
      host.remove();
    },
  };
}

if (typeof document !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  const boot = () => { initAbdeepLiveModMatrix(); };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
