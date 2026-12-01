// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initAbdeepLiveLcd } from '../js/abdeep_live_lcd_bridge.js';
import { initAbdeepLiveModMatrix } from '../js/abdeep_live_modmatrix_bridge.js';

describe('T5.5 Wave 1: ABDEep live #lcd-text & <mod-matrix-modal> bridges', () => {
  beforeEach(() => {
    window.MIDI_NRPN_MAP = { vcf_cutoff: 'VCF' };
    window.formatParamValue = (_id, norm) => `${Math.round(norm * 100)}%`;
  });

  afterEach(() => {
    window.abdeepDisplayHost?.destroy?.();
    delete window.abdeepDisplayHost;
    document.body.innerHTML = '';
  });

  it('connects #lcd-text to DisplayStateBus OLED, filters engine_echo, and enforces P3 notice lock', () => {
    const lcd = document.createElement('div');
    lcd.id = 'lcd-text';
    document.body.appendChild(lcd);

    const host = initAbdeepLiveLcd(lcd, { idleTitle: 'DM12 LIVE', timeoutMs: null });
    expect(lcd.dataset.displayKind).toBe('idle');
    expect(lcd.querySelector('strong')?.textContent).toBe('DM12 LIVE');

    window.updateParameterLcdReadout('vcf_cutoff', 0.75, 'Cutoff');
    expect(lcd.querySelector('.lcd-label')?.textContent).toBe('VCF');
    expect(lcd.querySelector('strong')?.textContent).toBe('CUTOFF');
    expect(lcd.querySelector('.lcd-value')?.textContent).toBe('75%');

    window.updateParameterLcdReadout('vcf_cutoff', 0.1, 'Reso', 'VCF', 'engine_echo');
    expect(lcd.querySelector('strong')?.textContent).toBe('CUTOFF');

    window.abdeepLcdFlashNotice('SAVED', 'Bank A-01', { timeoutMs: null });
    window.updateParameterLcdReadout('vcf_cutoff', 0.2, 'Ignored');
    expect(lcd.querySelector('strong')?.textContent).toBe('SAVED');

    host.destroy();
  });

  it('mounts 32-slot ModMatrix v2 inside <mod-matrix-modal>, hides legacy UI & normalizes APVTS values', () => {
    const backdrop = document.createElement('div');
    backdrop.id = 'modmatrix-modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal">
        <div class="modal-body">
          <div class="modmatrix-controls-row"></div>
          <div id="mod-block-banner"></div>
          <div class="modmatrix-grid"></div>
          <canvas class="modmatrix-canvas"></canvas>
        </div>
      </div>`;
    document.body.appendChild(backdrop);

    const cache = {
      mod_matrix_slot1_src: 7 / 22,
      mod_matrix_slot1_dest: 19 / 129,
      mod_matrix_slot1_depth: (64 + 128) / 255,
    };
    const bridge = { parameterCache: cache, setParameter: vi.fn() };
    const api = initAbdeepLiveModMatrix(backdrop, { bridge, appMode: 'advanced' });

    expect(backdrop.querySelector('.modmatrix-controls-row').style.display).toBe('none');
    expect(backdrop.querySelectorAll('.mod-matrix__page-btn')).toHaveLength(4);
    expect(backdrop.querySelector('.mod-matrix__row[data-bus="0"] [data-field="source"]').value).toBe('7');

    const depthInp = backdrop.querySelector('.mod-matrix__row[data-bus="0"] [data-field="depth"]');
    depthInp.value = '0';
    depthInp.dispatchEvent(new Event('input', { bubbles: true }));

    expect(bridge.setParameter).toHaveBeenCalledWith('mod_matrix_slot1_src', expect.closeTo(7 / 22, 4));
    expect(bridge.setParameter).toHaveBeenCalledWith('mod_matrix_slot1_dest', expect.closeTo(19 / 129, 4));
    expect(bridge.setParameter).toHaveBeenCalledWith('mod_matrix_slot1_depth', expect.closeTo(128 / 255, 4));

    backdrop.querySelector('[data-view="graph"]').click();
    expect(backdrop.querySelector('.mod-matrix').dataset.viewMode).toBe('graph');
    api.destroy();
  });
});
