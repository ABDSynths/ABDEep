/**
 * ABDEep -- js/abdeep_live_navbar_menus.js
 * Canonical SynthNavBar menu tree & ABDShared theme families with separate Light/Dark polarity.
 * Strictly < 200 lines. Zero emojis. Zero hardcoded colors.
 */

import { THEME_FAMILIES } from '@abdsynths/shared/components';
import { t } from './i18n/index.js';

const tr = (key, fallback) => {
  const value = t(key);
  return value === key ? fallback : value;
};

export const ABDEEP_THEME_FAMILIES = Object.freeze(
  THEME_FAMILIES.map(({ family, label }) => Object.freeze({ family, label })),
);

const LEGACY_MAP = {
  default: 'deepmind-dark',
  deepmind: 'deepmind-dark',
  light: 'deepmind-light',
  'juno-106': 'juno-dark',
  'virus-snow': 'virus-snow-light',
  neuron: 'neuron-light',
};

const VALID_FAMILIES = new Set(ABDEEP_THEME_FAMILIES.map((f) => f.family));

export function parseThemeId(id) {
  const raw = String(id || '').trim();
  const mapped = LEGACY_MAP[raw] || raw;
  const polarity = mapped.endsWith('-light') ? 'light' : 'dark';
  const base = mapped.replace(/-(light|dark)$/, '');
  if (VALID_FAMILIES.has(base)) { return { family: base, polarity }; }
  return { family: 'deepmind', polarity: 'dark' };
}

export function normalizeAbdeepTheme(id) {
  const { family, polarity } = parseThemeId(id);
  return `${family}-${polarity}`;
}

export function resolvePolarityToggle(themeId) {
  const { family, polarity } = parseThemeId(themeId);
  return `${family}-${polarity === 'light' ? 'dark' : 'light'}`;
}

export function resolveFamilyChange(currentThemeId, nextFamily) {
  const { polarity } = parseThemeId(currentThemeId);
  const fam = VALID_FAMILIES.has(nextFamily) ? nextFamily : 'deepmind';
  return `${fam}-${polarity}`;
}

export const PROXY_CLICK_MAP = {
  newPatch: 'menu-new-patch',
  bankManager: 'menu-bank-manager',
  dumpMidi: 'menu-dump-midi',
  save: 'menu-save',
  saveAs: 'menu-save-as',
  copyPreset: 'menu-copy-preset',
  pastePreset: 'menu-paste-preset',
  undo: 'menu-undo',
  redo: 'menu-redo',
  midiLearn: 'menu-midi-learn',
  settings: 'menu-properties',
  'setMode:abyssmind_pro': 'menu-mode-abyssmind',
  'setMode:deepmind_web_standalone': 'menu-mode-standalone',
  'setMode:deepmind_hw_controller': 'menu-mode-controller',
  'setPoly:poly': 'menu-poly-poly',
  'setPoly:mono': 'menu-poly-mono',
  'setPoly:unison2': 'menu-poly-unison2',
  'setPoly:unison3': 'menu-poly-unison3',
  'setPoly:unison4': 'menu-poly-unison4',
  'setPoly:unison6': 'menu-poly-unison6',
  'setPoly:unison12': 'menu-poly-unison12',
  debugUnison: 'menu-debug-unison',
  calibrationLab: 'menu-calibration-lab',
  sysexInspector: 'menu-sysex-inspector',
  oscilloscope: 'menu-oscilloscope',
  shortcuts: 'menu-keyboard-shortcuts',
  manual: 'menu-manual',
  checkUpdates: 'menu-check-updates',
  about: 'menu-about',
};

export function buildAbdeepNavMenus() {
  return [
    {
      name: tr('navbar.file', 'File'),
      items: [
        { label: tr('navbar.newPatch', 'New Patch'), action: 'newPatch', shortcut: 'Ctrl+N' },
        { separator: true },
        { label: tr('navbar.bankManager', 'Bank Manager...'), action: 'bankManager' },
        { separator: true },
        { label: tr('navbar.dumpMidi', 'MIDI Dump...'), action: 'dumpMidi' },
        { label: tr('navbar.save', 'Save Patch'), action: 'save' },
        { label: tr('navbar.saveAs', 'Save Patch As...'), action: 'saveAs' },
      ],
    },
    {
      name: tr('navbar.edit', 'Edit'),
      items: [
        { label: tr('navbar.copyPreset', 'Copy Preset'), action: 'copyPreset', shortcut: 'Ctrl+C' },
        { label: tr('navbar.pastePreset', 'Paste Preset'), action: 'pastePreset', shortcut: 'Ctrl+V' },
        { separator: true },
        { label: tr('navbar.undo', 'Undo'), action: 'undo', shortcut: 'Ctrl+Z' },
        { label: tr('navbar.redo', 'Redo'), action: 'redo', shortcut: 'Ctrl+Y' },
        { separator: true },
        { label: tr('navbar.midiLearn', 'MIDI Learn'), action: 'midiLearn', shortcut: 'Ctrl+L' },
        { separator: true },
        { label: tr('navbar.settings', 'Settings...'), action: 'settings' },
      ],
    },
    {
      name: tr('navbar.mode', 'Mode'),
      items: [
        { label: tr('navbar.modePro', 'AbyssMind Pro (Web & HW)'), action: 'setMode', value: 'abyssmind_pro' },
        { label: tr('navbar.modeStandalone', 'DM12 Web Standalone (WASM)'), action: 'setMode', value: 'deepmind_web_standalone' },
        { label: tr('navbar.modeController', 'DM12 HW Controller'), action: 'setMode', value: 'deepmind_hw_controller' },
        { separator: true },
        {
          label: tr('navbar.polyphony', 'Polyphony Mode'),
          submenu: ['poly', 'mono', 'unison2', 'unison3', 'unison4', 'unison6', 'unison12'].map((v) => ({
            label: v === 'poly'
              ? tr('navbar.poly', 'Poly')
              : (v === 'mono' ? tr('navbar.mono', 'Mono') : t('navbar.unison', { n: v.slice(6) })),
            action: 'setPoly',
            value: v,
          })),
        },
      ],
    },
    {
      name: tr('navbar.view', 'View'),
      items: [
        {
          label: tr('navbar.theme', 'Theme'),
          submenu: [
            { label: tr('navbar.togglePolarity', 'Toggle Light / Dark'), action: 'togglePolarity' },
            { separator: true },
            ...ABDEEP_THEME_FAMILIES.map((f) => ({ label: f.label, action: 'setThemeFamily', value: f.family })),
          ],
        },
        {
          label: tr('navbar.language', 'Language'),
          submenu: [
            { label: tr('navbar.spanish', 'Espanol (ES)'), action: 'setLocale', value: 'es' },
            { label: tr('navbar.english', 'English (EN)'), action: 'setLocale', value: 'en' },
          ],
        },
        { separator: true },
        { label: tr('navbar.debugUnison', 'Debug: Unison Stacking...'), action: 'debugUnison' },
        { label: tr('navbar.calibrationLab', 'Calibration Lab Diagnostics...'), action: 'calibrationLab' },
        { label: tr('navbar.sysexInspector', 'Live SysEx Inspector...'), action: 'sysexInspector', shortcut: 'Ctrl+I' },
        { label: tr('navbar.oscilloscope', 'Oscilloscope & Spectrum...'), action: 'oscilloscope', shortcut: 'Ctrl+O' },
        { separator: true },
        { label: tr('navbar.shortcuts', 'Keyboard Shortcuts'), action: 'shortcuts', shortcut: '?' },
      ],
    },
    {
      name: tr('navbar.help', 'Help'),
      items: [
        { label: tr('navbar.documentation', 'Documentation / User Guide'), action: 'manual', shortcut: 'F1' },
        { label: tr('navbar.checkUpdates', 'Check for Updates...'), action: 'checkUpdates' },
        { separator: true },
        { label: tr('navbar.about', 'About ABD Eep...'), action: 'about' },
      ],
    },
  ];
}
