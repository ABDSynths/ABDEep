/**
 * ABDEep -- js/abdeep_display_host.js
 * Host adapter binding ABDShared 7-state DisplayStateBus & shared metrology (`VoiceLeds`, `TrafficCounters`)
 * to ABDEep's OLED screen and Programmer console without breaking legacy DOM globals.
 * Strictly < 90 lines. Zero emojis.
 */

import {
  createDisplayStateBus,
  mountKitTrafficCounters,
  mountKitVoiceLeds,
  mountUniversalLcd,
} from '@abdsynths/shared/components/unit-kit';

export function readAbdeepLcdTimeoutMs() {
  try {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('abd-eep-lcd-timeout') : null;
    if (saved === null) { return 2000; }
    if (saved === 'off') { return null; }
    const ms = parseInt(saved, 10);
    return Number.isNaN(ms) ? 2000 : ms;
  } catch {
    return 2000;
  }
}

export function createAbdeepDisplayHost(lcdEl, options = {}) {
  const bus = createDisplayStateBus({
    idleTitle: options.idleTitle || 'INITIAL PATCH',
    timeoutMs: options.timeoutMs !== undefined ? options.timeoutMs : readAbdeepLcdTimeoutMs(),
  });
  const lcd = lcdEl ? mountUniversalLcd(lcdEl, { variant: 'oled', inPlace: true, bus }) : null;
  return {
    bus,
    lcd,
    destroy() {
      lcd?.destroy();
      bus.destroy();
    },
  };
}

export { mountKitVoiceLeds, mountKitTrafficCounters };

if (typeof window !== 'undefined') {
  window.ABDDeepUnitKit = {
    ...(window.ABDDeepUnitKit || {}),
    createAbdeepDisplayHost,
    mountKitVoiceLeds,
    mountKitTrafficCounters,
  };
}
