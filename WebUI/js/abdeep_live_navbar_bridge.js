/**
 * ABDEep -- js/abdeep_live_navbar_bridge.js
 * Mounts canonical ABDShared SynthNavBar inside #top-bar & wires suite Dark/Light families.
 * Strictly < 165 lines. Zero emojis. ESLint clean.
 */

import '@abdsynths/shared/styles/components/navbar.css';
import '@abdsynths/shared/styles/themes/deepmind.css';
import '@abdsynths/shared/styles/themes/deepmind-light.css';
import '@abdsynths/shared/styles/themes/ms2000.css';
import '@abdsynths/shared/styles/themes/ms2000-light.css';
import '@abdsynths/shared/styles/themes/microkorg.css';
import '@abdsynths/shared/styles/themes/microkorg-light.css';
import '@abdsynths/shared/styles/themes/advanced.css';
import '@abdsynths/shared/styles/themes/advanced-light.css';
import '@abdsynths/shared/styles/themes/juno.css';
import '@abdsynths/shared/styles/themes/juno-light.css';
import '@abdsynths/shared/styles/themes/virus-snow.css';
import '@abdsynths/shared/styles/themes/virus-snow-dark.css';
import '@abdsynths/shared/styles/themes/audiolab.css';
import '@abdsynths/shared/styles/themes/audiolab-light.css';
import '@abdsynths/shared/styles/themes/cz101.css';
import '@abdsynths/shared/styles/themes/cz101-light.css';
import '@abdsynths/shared/styles/themes/mc303.css';
import '@abdsynths/shared/styles/themes/mc303-light.css';
import '@abdsynths/shared/styles/themes/dr5.css';
import '@abdsynths/shared/styles/themes/dr5-light.css';
import '@abdsynths/shared/styles/themes/neuron-dark.css';
import '@abdsynths/shared/styles/themes/neuron-light.css';
import '../css/abdeep-shared-themes-bridge.css';

import { createSynthNavBar } from '@abdsynths/shared/components';
import {
  PROXY_CLICK_MAP,
  buildAbdeepNavMenus,
  normalizeAbdeepTheme,
  parseThemeId,
  resolveFamilyChange,
  resolvePolarityToggle,
} from './abdeep_live_navbar_menus.js';
import { setLocale } from './i18n/index.js';

const SUN_SVG = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="3"/><line x1="8" y1="1.5" x2="8" y2="3"/><line x1="8" y1="13" x2="8" y2="14.5"/><line x1="1.5" y1="8" x2="3" y2="8"/><line x1="13" y1="8" x2="14.5" y2="8"/><line x1="3.4" y1="3.4" x2="4.5" y2="4.5"/><line x1="11.5" y1="11.5" x2="12.6" y2="12.6"/><line x1="12.6" y1="3.4" x2="11.5" y2="4.5"/><line x1="4.5" y1="11.5" x2="3.4" y2="12.6"/></svg>';
const MOON_SVG = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 9.8A5.5 5.5 0 0 1 6.2 2.5a5.5 5.5 0 1 0 7.3 7.3Z"/></svg>';

let activeNavBar = null;
let currentTheme = 'deepmind-dark';

function syncPolarityBtn(themeId) {
  const btn = typeof document !== 'undefined' ? document.getElementById('abdeep-theme-polarity-btn') : null;
  if (!btn) { return; }
  const isLight = themeId.endsWith('-light');
  const tip = isLight ? 'Switch to Dark theme' : 'Switch to Light theme';
  btn.innerHTML = isLight ? MOON_SVG : SUN_SVG;
  btn.setAttribute('aria-label', tip);
  btn.setAttribute('data-ctrl-tooltip', tip);
}

export function applyAbdeepSuiteTheme(themeId) {
  currentTheme = normalizeAbdeepTheme(themeId);
  if (typeof document !== 'undefined') {
    document.documentElement?.setAttribute('data-theme', currentTheme);
    document.body?.setAttribute('data-theme', currentTheme);
    const settingsSel = document.getElementById('settings-theme-select');
    if (settingsSel) { settingsSel.value = currentTheme; }
  }
  try {
    if (typeof localStorage !== 'undefined') { localStorage.setItem('abd-eep-theme', currentTheme); }
  } catch { /* ignore storage errors */ }
  syncPolarityBtn(currentTheme);
  if (activeNavBar) {
    const { family } = parseThemeId(currentTheme);
    activeNavBar.setActiveValues({ ...(activeNavBar.options.activeValues || {}), setThemeFamily: family });
  }
  return currentTheme;
}

export function applyAbdeepLocale(locale) {
  const next = setLocale(locale);
  activeNavBar?.setMenus?.(buildAbdeepNavMenus());
  return next;
}

export function initAbdeepLiveNavBar(headerOverride = null) {
  if (typeof document === 'undefined') { return null; }
  const header = headerOverride || document.getElementById('top-bar');
  if (!header) { return null; }

  activeNavBar?.destroy?.();
  activeNavBar = null;

  const legacyNav = header.querySelector('.menu-nav');
  if (legacyNav) { legacyNav.hidden = true; legacyNav.style.display = 'none'; }
  const legacyTitle = header.querySelector('#app-title-mini');
  if (legacyTitle) { legacyTitle.hidden = true; legacyTitle.style.display = 'none'; }

  const hud = document.createElement('div');
  hud.className = 'abdeep-nav-hud';
  for (const sel of [
    '#app-operating-mode-select', '#wasm-audio-toggle-btn', '#ctrl-overlay',
    '#midi-activity-led', '#reconnect-hw-btn', '#midi-connection-indicator',
  ]) {
    const node = header.querySelector(sel);
    if (node) { hud.appendChild(node); }
  }

  const polarityBtn = document.createElement('button');
  polarityBtn.type = 'button';
  polarityBtn.id = 'abdeep-theme-polarity-btn';
  polarityBtn.className = 'abd-nav-theme-btn';
  polarityBtn.addEventListener('click', () => applyAbdeepSuiteTheme(resolvePolarityToggle(currentTheme)));
  hud.appendChild(polarityBtn);

  let host = header.querySelector('.abdeep-shared-navbar-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'abdeep-shared-navbar-host';
    header.prepend(host);
  }
  host.replaceChildren();

  let savedTheme = 'deepmind-dark';
  let savedMode = 'abyssmind_pro';
  try {
    if (typeof localStorage !== 'undefined') {
      savedTheme = localStorage.getItem('abd-eep-theme') || 'deepmind-dark';
      savedMode = localStorage.getItem('abd-eep-operating-mode') || savedMode;
    }
  } catch { /* ignore storage errors */ }

  const initialNorm = normalizeAbdeepTheme(savedTheme);
  activeNavBar = createSynthNavBar({
    container: host,
    brand: { title: 'ABDEEP', subtitle: 'DM12' },
    brandPosition: 'right',
    menus: buildAbdeepNavMenus(),
    aboutDialog: false,
    enableGlobalShortcuts: false,
    activeValues: { setThemeFamily: parseThemeId(initialNorm).family, setMode: savedMode },
    rightSlot: hud,
    onAction: (action, value) => {
      if (action === 'togglePolarity') { applyAbdeepSuiteTheme(resolvePolarityToggle(currentTheme)); return; }
      if (action === 'setThemeFamily') { applyAbdeepSuiteTheme(resolveFamilyChange(currentTheme, value)); return; }
      if (action === 'setLocale') { applyAbdeepLocale(value); return; }
      if (action === 'settings' && typeof window !== 'undefined' && typeof window.openAbdeepGlobalSettings === 'function') {
        window.openAbdeepGlobalSettings();
        return;
      }
      const key = value !== undefined ? `${action}:${value}` : action;
      const targetId = PROXY_CLICK_MAP[key] || PROXY_CLICK_MAP[action];
      if (targetId) { document.getElementById(targetId)?.click(); }
      if (action === 'setMode' && activeNavBar) {
        activeNavBar.setActiveValues({ ...(activeNavBar.options.activeValues || {}), setMode: value });
      }
    },
  });

  const opSel = hud.querySelector('#app-operating-mode-select');
  opSel?.addEventListener('change', () => {
    activeNavBar?.setActiveValues({ ...(activeNavBar.options.activeValues || {}), setMode: opSel.value });
  });

  if (typeof window !== 'undefined') { window.setActiveTheme = applyAbdeepSuiteTheme; }
  applyAbdeepSuiteTheme(initialNorm);
  return activeNavBar;
}

if (typeof document !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  window.setActiveTheme = applyAbdeepSuiteTheme;
  const boot = () => { initAbdeepLiveNavBar(); };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
}
