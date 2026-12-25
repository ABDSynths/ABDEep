/**
 * ABDEep -- js/i18n/en.js
 * English layer-2 dictionary merged onto the shared SHARED_EN.
 */

import { SHARED_EN, deepMergeLocales } from '@abdsynths/shared/i18n';

const abdeepEn = {
  navbar: {
    file: 'File',
    edit: 'Edit',
    mode: 'Mode',
    view: 'View',
    help: 'Help',
    newPatch: 'New Patch',
    bankManager: 'Bank Manager...',
    dumpMidi: 'MIDI Dump...',
    save: 'Save Patch',
    saveAs: 'Save Patch As...',
    copyPreset: 'Copy Preset',
    pastePreset: 'Paste Preset',
    undo: 'Undo',
    redo: 'Redo',
    midiLearn: 'MIDI Learn',
    settings: 'Settings...',
    modePro: 'AbyssMind Pro (Web & HW)',
    modeStandalone: 'DM12 Web Standalone (WASM)',
    modeController: 'DM12 HW Controller',
    polyphony: 'Polyphony Mode',
    poly: 'Poly',
    mono: 'Mono',
    unison: 'Unison-{n}',
    theme: 'Theme',
    togglePolarity: 'Toggle Light / Dark',
    language: 'Language',
    spanish: 'Espanol (ES)',
    english: 'English (EN)',
    debugUnison: 'Debug: Unison Stacking...',
    calibrationLab: 'Calibration Lab Diagnostics...',
    sysexInspector: 'Live SysEx Inspector...',
    oscilloscope: 'Oscilloscope & Spectrum...',
    shortcuts: 'Keyboard Shortcuts',
    documentation: 'Documentation / User Guide',
    checkUpdates: 'Check for Updates...',
    about: 'About ABD Eep...',
  },
  settings: {
    badge: 'SETTINGS',
    title: 'Audio & MIDI Settings',
    close: 'Close',
    localeLabel: 'Language',
    schemeLabel: 'Appearance',
    themeLabel: 'Theme Family',
  },
  notices: {
    workspaceDirSaved: 'Working directory saved: {dir}',
    banksRootSaved: 'Banks folder saved: {dir}',
    banksRootUnavailable: 'No folder picker is available. Install the native host or use a compatible browser.',
    audioUnavailable: 'The host does not expose audio configuration; defaults are used.',
  },
};

export const en = deepMergeLocales(SHARED_EN, abdeepEn);
