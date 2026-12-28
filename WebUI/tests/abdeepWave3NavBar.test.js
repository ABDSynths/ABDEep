// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyAbdeepSuiteTheme, initAbdeepLiveNavBar } from '../js/abdeep_live_navbar_bridge.js';
import { THEME_FAMILIES } from '../../../ABDShared/Components/Theme/themeCatalog.js';

function makeTopBarDom() {
  const header = document.createElement('header');
  header.id = 'top-bar';
  header.innerHTML = `
    <div class="menu-nav">
      <div class="menu-item">File<ul><li id="menu-bank-manager">Bank Manager...</li></ul></div>
    </div>
    <div id="app-title-mini">ABD EEP CONTROLLER</div>
    <select id="app-operating-mode-select"><option value="abyssmind_pro">Pro</option></select>
    <button id="wasm-audio-toggle-btn" type="button">AUDIO</button>
    <div id="ctrl-overlay"></div>
    <div id="midi-activity-led"></div>
    <button id="reconnect-hw-btn" type="button"></button>
    <div id="midi-connection-indicator"></div>
  `;
  document.body.appendChild(header);
  return header;
}

describe('T5.5 Wave 3 (SynthNavBar + Suite Family & Polarity Themes)', () => {
  afterEach(() => {
    delete window.setActiveTheme;
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('data-theme');
    document.body.removeAttribute('data-theme');
    localStorage.clear();
  });

  it('mounts ABDShared SynthNavBar with 5 menus, moves HUD right & proxies clicks', () => {
    const header = makeTopBarDom();
    const bankSpy = vi.fn();
    document.getElementById('menu-bank-manager').addEventListener('click', bankSpy);

    const nav = initAbdeepLiveNavBar(header);
    expect(header.querySelector('.abd-synth-navbar')).not.toBeNull();
    expect(header.querySelector('.menu-nav').hidden).toBe(true);
    const triggers = [...header.querySelectorAll('.nav-menu-trigger')].map((el) => el.textContent.trim());
    expect(triggers).toEqual(['File', 'Edit', 'Mode', 'View', 'Help']);
    expect(header.querySelector('.nav-right #app-operating-mode-select')).not.toBeNull();

    header.querySelector('[data-menu="File"]').click();
    header.querySelector('[data-action="bankManager"]').click();
    expect(bankSpy).toHaveBeenCalledTimes(1);

    nav.destroy();
  });

  it('keeps Light/Dark polarity when switching theme family and flips family via Toggle Light / Dark', () => {
    const header = makeTopBarDom();
    const nav = initAbdeepLiveNavBar(header);

    applyAbdeepSuiteTheme('deepmind-light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('deepmind-light');

    header.querySelector('[data-menu="View"]').click();
    header.querySelector('[data-action="setThemeFamily"][data-value="ms2000"]').click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('ms2000-light');

    header.querySelector('[data-menu="View"]').click();
    header.querySelector('[data-action="togglePolarity"]').click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('ms2000-dark');

    header.querySelector('#abdeep-theme-polarity-btn').click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('ms2000-light');

    header.querySelector('[data-menu="View"]').click();
    const familyItems = [...header.querySelectorAll('[data-action="setThemeFamily"]')];
    expect(familyItems).toHaveLength(THEME_FAMILIES.length);
    expect(familyItems.map((el) => el.dataset.value)).toContain('microkorg');
    header.querySelector('[data-action="setThemeFamily"][data-value="microkorg"]').click();
    expect(document.documentElement.getAttribute('data-theme')).toBe('microkorg-light');

    nav.destroy();
  });
});
