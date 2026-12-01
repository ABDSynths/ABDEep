/**
 * ABDEep -- js/abdeep_live_lcd_bridge.js
 * Binds live #lcd-text in ABDEep Programmer to ABDShared DisplayStateBus + mountUniversalLcd ('oled').
 * Strictly < 95 lines. Zero emojis. ESLint clean.
 */

import { createAbdeepDisplayHost } from './abdeep_display_host.js';

export function initAbdeepLiveLcd(lcdElOverride = null, options = {}) {
  const lcdEl = lcdElOverride || (typeof document !== 'undefined' ? document.getElementById('lcd-text') : null);
  if (!lcdEl) { return null; }

  if (lcdEl._abdeepDisplayHost) {
    lcdEl._abdeepDisplayHost.destroy();
  }

  const host = createAbdeepDisplayHost(lcdEl, {
    idleTitle: options.idleTitle || 'INITIAL PATCH',
    timeoutMs: options.timeoutMs,
  });
  lcdEl._abdeepDisplayHost = host;

  if (typeof window !== 'undefined') {
    window.abdeepDisplayHost = host;
    window.updateParameterLcdReadout = function updateParameterLcdReadout(
      paramId,
      normalizedVal,
      customTitle,
      customCategory,
      origin = 'user',
    ) {
      if (!paramId) { return; }
      const nrpn = window.MIDI_NRPN_MAP && window.MIDI_NRPN_MAP[paramId];
      const category = customCategory || nrpn || 'PARAMETER';
      const title = (customTitle || paramId).toUpperCase();
      const displayVal = typeof window.formatParamValue === 'function'
        ? window.formatParamValue(paramId, normalizedVal)
        : (typeof normalizedVal === 'number' ? normalizedVal.toFixed(2) : String(normalizedVal));
      host.bus.showParam(category, title, displayVal, { origin });
    };

    window.abdeepLcdFlashNotice = (action, detail = '', opts = {}) => host.bus.flashNotice(action, detail, opts);
    window.abdeepLcdSetIdle = (title, meta = {}) => host.bus.setIdle(title, meta);
    window.abdeepLcdSetMidiLearn = (active, label = '', status = '') => host.bus.setMidiLearn(active, label, status);
    window.abdeepLcdShowSysEx = (phase, detail = '', opts = {}) => host.bus.showSysEx(phase, detail, opts);
  }

  return host;
}

if (typeof document !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  const boot = () => { initAbdeepLiveLcd(); };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}
