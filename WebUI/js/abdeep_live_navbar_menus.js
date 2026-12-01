/**
 * ABDEep -- js/abdeep_live_navbar_menus.js
 * Canonical SynthNavBar menu tree & ABDShared theme families with separate Light/Dark polarity.
 * Strictly < 135 lines. Zero emojis. Zero hardcoded colors.
 */

export const ABDEEP_THEME_FAMILIES = Object.freeze([
  { family: 'deepmind', label: 'DeepMind 12 (Default)' },
  { family: 'ms2000', label: 'MS2000 Teal' },
  { family: 'advanced', label: 'Advanced Amber' },
  { family: 'juno', label: 'Juno-106' },
  { family: 'virus-snow', label: 'Virus Snow' },
  { family: 'audiolab', label: 'AudioLab Pro' },
  { family: 'cz101', label: 'CZ-101 Heritage' },
  { family: 'mc303', label: 'MC-303 Groovebox' },
  { family: 'dr5', label: 'Boss DR-5' },
  { family: 'neuron', label: 'Axionik / Neuron' },
]);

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
      name: 'File',
      items: [
        { label: 'New Patch', action: 'newPatch', shortcut: 'Ctrl+N' },
        { separator: true },
        { label: 'Bank Manager...', action: 'bankManager' },
        { separator: true },
        { label: 'MIDI Dump...', action: 'dumpMidi' },
        { label: 'Save Patch', action: 'save' },
        { label: 'Save Patch As...', action: 'saveAs' },
      ],
    },
    {
      name: 'Edit',
      items: [
        { label: 'Copy Preset', action: 'copyPreset', shortcut: 'Ctrl+C' },
        { label: 'Paste Preset', action: 'pastePreset', shortcut: 'Ctrl+V' },
        { separator: true },
        { label: 'Undo', action: 'undo', shortcut: 'Ctrl+Z' },
        { label: 'Redo', action: 'redo', shortcut: 'Ctrl+Y' },
        { separator: true },
        { label: 'MIDI Learn', action: 'midiLearn', shortcut: 'Ctrl+L' },
        { separator: true },
        { label: 'Settings...', action: 'settings' },
      ],
    },
    {
      name: 'Mode',
      items: [
        { label: 'AbyssMind Pro (Web & HW)', action: 'setMode', value: 'abyssmind_pro' },
        { label: 'DM12 Web Standalone (WASM)', action: 'setMode', value: 'deepmind_web_standalone' },
        { label: 'DM12 HW Controller', action: 'setMode', value: 'deepmind_hw_controller' },
        { separator: true },
        {
          label: 'Polyphony Mode',
          submenu: ['poly', 'mono', 'unison2', 'unison3', 'unison4', 'unison6', 'unison12'].map((v) => ({
            label: v === 'poly' ? 'Poly' : (v === 'mono' ? 'Mono' : `Unison-${v.slice(6)}`),
            action: 'setPoly',
            value: v,
          })),
        },
      ],
    },
    {
      name: 'View',
      items: [
        {
          label: 'Theme',
          submenu: [
            { label: 'Toggle Light / Dark', action: 'togglePolarity' },
            { separator: true },
            ...ABDEEP_THEME_FAMILIES.map((f) => ({ label: f.label, action: 'setThemeFamily', value: f.family })),
          ],
        },
        { separator: true },
        { label: 'Debug: Unison Stacking...', action: 'debugUnison' },
        { label: 'Calibration Lab Diagnostics...', action: 'calibrationLab' },
        { label: 'Live SysEx Inspector...', action: 'sysexInspector', shortcut: 'Ctrl+I' },
        { label: 'Oscilloscope & Spectrum...', action: 'oscilloscope', shortcut: 'Ctrl+O' },
        { separator: true },
        { label: 'Keyboard Shortcuts', action: 'shortcuts', shortcut: '?' },
      ],
    },
    {
      name: 'Help',
      items: [
        { label: 'Documentation / User Guide', action: 'manual', shortcut: 'F1' },
        { label: 'Check for Updates...', action: 'checkUpdates' },
        { separator: true },
        { label: 'About ABD Eep...', action: 'about' },
      ],
    },
  ];
}
