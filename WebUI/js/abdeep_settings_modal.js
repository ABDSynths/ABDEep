/**
 * ABDEep -- js/abdeep_settings_modal.js
 * Shared GlobalSettingsModal for audio/MIDI, appearance, language and the single workspace.
 * Strictly < 150 lines. Zero hardcoded colors.
 */

import { createGlobalSettingsModal } from '@abdsynths/shared/components';
import '@abdsynths/shared/components/AudioMidiSettings/global-settings.css';
import { getLocale, setLocale, t } from './i18n/index.js';
import { normalizeAbdeepTheme, parseThemeId, resolveFamilyChange } from './abdeep_live_navbar_menus.js';
import { createAbdeepNotices } from './abdeep_notices.js';

const WORKSPACE_KEY = 'abdsynths.workspaceDir';
const BANKS_ROOT_KEY = 'abdsynths.banksRootDir';
const THEME_KEY = 'abd-eep-theme';

function readStorage(key) {
  try { return localStorage.getItem(key) || ''; } catch { return ''; }
}

function writeStorage(key, value) {
  try { localStorage.setItem(key, value); } catch { /* ignore storage errors */ }
}

export function getAbdeepWorkspaceDir() {
  return readStorage(WORKSPACE_KEY);
}

export function getAbdeepBanksRoot() {
  return readStorage(BANKS_ROOT_KEY);
}

export function getAbdeepThemeId() {
  const live = typeof document !== 'undefined' ? document.documentElement?.getAttribute('data-theme') : '';
  return normalizeAbdeepTheme(live || readStorage(THEME_KEY) || 'deepmind-dark');
}

function getScheme() {
  return parseThemeId(getAbdeepThemeId()).polarity;
}

function applyTheme(themeId) {
  const next = normalizeAbdeepTheme(themeId);
  if (typeof document !== 'undefined') {
    document.documentElement?.setAttribute('data-theme', next);
    document.body?.setAttribute('data-theme', next);
  }
  writeStorage(THEME_KEY, next);
  return next;
}

async function pickBanksRoot(env, notices) {
  let canPick = false;
  try {
    if (typeof env?.__ABD_BRIDGE__?.banksFs === 'function') {
      canPick = true;
      const res = await env.__ABD_BRIDGE__.banksFs('banksFs.pickBanksRootDir', {});
      const dir = typeof res === 'string' ? res : res?.banksRootDir;
      if (dir) { return dir; }
    } else if (typeof env?.__abdBanksFs === 'function') {
      canPick = true;
      const res = JSON.parse(await env.__abdBanksFs('banksFs.pickBanksRootDir', '{}') || '{}');
      if (res?.banksRootDir) { return res.banksRootDir; }
    } else if (typeof env?.showDirectoryPicker === 'function') {
      canPick = true;
      const handle = await env.showDirectoryPicker({ mode: 'readwrite' });
      if (handle) { env.__abdeepDirHandle = handle; return handle.name; }
    }
  } catch { /* user cancelled the native picker */ }
  if (!canPick) { notices.warn(t('notices.banksRootUnavailable')); }
  return '';
}

export function createAbdeepSettingsController(options = {}) {
  const env = options.env || (typeof window !== 'undefined' ? window : {});
  const notices = options.notices || createAbdeepNotices({ t });
  const factory = options.modalFactory || createGlobalSettingsModal;
  const audio = {
    isStandalone: env.isStandalone !== false,
    audioDevices: [], currentAudioDevice: 0,
    sampleRates: [44100, 48000], currentSampleRate: 48000,
    bufferSizes: [128, 256, 512], currentBufferSize: 256,
    ...(options.audioConfig || env.abdeepAudioConfig || {}),
  };
  const state = {
    workingDirectory: readStorage(WORKSPACE_KEY),
    banksRootDir: readStorage(BANKS_ROOT_KEY),
  };
  let modal = null;

  const persistWorkspace = (dir) => {
    if (!dir || dir === state.workingDirectory) { return dir; }
    state.workingDirectory = dir;
    writeStorage(WORKSPACE_KEY, dir);
    env.__abdeepWorkspaceDir = dir;
    return dir;
  };

  const commitBanksRoot = (dir) => {
    if (!dir || dir === state.banksRootDir) { return; }
    state.banksRootDir = dir;
    writeStorage(BANKS_ROOT_KEY, dir);
    env.__abdeepBanksRoot = dir;
    try { env.__ABD_BRIDGE__?.banksFs?.('banksFs.setConfig', { banksRootDir: dir }); } catch { /* host may be old */ }
    notices.success(t('notices.banksRootSaved', { dir }));
  };

  modal = factory({
    id: options.id || 'abdeep-global-settings-dialog',
    labels: {
      badge: t('settings.badge'),
      title: t('settings.title'),
      close: t('settings.close'),
      localeLabel: t('settings.localeLabel'),
      schemeLabel: t('settings.schemeLabel'),
      themeLabel: t('settings.themeLabel'),
    },
    initialState: {
      workingDirectory: state.workingDirectory,
      banksRootDir: state.banksRootDir,
      locale: getLocale(),
      colorScheme: getScheme(),
      themeFamily: parseThemeId(getAbdeepThemeId()).family,
    },
    getLocale,
    getScheme,
    getThemeFamily: () => parseThemeId(getAbdeepThemeId()).family,
    getAudioConfig: () => audio,
    getMidiDevices: () => options.getMidiDevices?.() ?? { isStandalone: audio.isStandalone, inputs: [], outputs: [] },
    isNative: () => Boolean(env.__JUCE__?.backend || env.juce),
    getBanksRootDir: state.banksRootDir ? () => state.banksRootDir : undefined,
    pickBanksRootDir: options.pickBanksRootDir || (() => pickBanksRoot(env, notices)),
    chooseWorkingDir: options.chooseWorkingDir || (() => pickBanksRoot(env, notices)),
    onCommit: (next) => { persistWorkspace(next?.workingDirectory); options.onCommit?.(next); },
    onBanksRootChange: commitBanksRoot,
    onLocaleChange: (locale) => { setLocale(locale); env.__abdeepLocale = getLocale(); },
    onSchemeChange: (scheme) => applyTheme(`${parseThemeId(getAbdeepThemeId()).family}-${scheme}`),
    onThemeFamilyChange: (family) => applyTheme(resolveFamilyChange(getAbdeepThemeId(), family)),
    onAudioConfigChange: (payload) => { Object.assign(audio, payload); options.onAudioConfigChange?.(payload); },
    onSelectAudioDevice: (id) => { audio.currentAudioDevice = id; },
    onSelectSampleRate: (rate) => { audio.currentSampleRate = rate; },
    onSelectBufferSize: (size) => { audio.currentBufferSize = size; },
    onRefreshMidi: () => options.onRefreshMidi?.(),
    onSelectMidiInput: (id) => options.onSelectMidiInput?.(id),
  });

  return {
    open: () => modal.open(),
    close: () => modal.close?.(),
    destroy: () => modal.destroy?.(),
    getState: () => ({ ...state, locale: getLocale(), colorScheme: getScheme(), themeFamily: parseThemeId(getAbdeepThemeId()).family }),
    getAudioConfig: () => audio,
    getModal: () => modal,
  };
}

let activeController = null;

export function openAbdeepGlobalSettings(options = {}) {
  activeController?.destroy?.();
  activeController = createAbdeepSettingsController(options);
  activeController.open();
  return activeController;
}

export function getActiveAbdeepSettings() {
  return activeController;
}

if (typeof window !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  window.openAbdeepGlobalSettings = openAbdeepGlobalSettings;
  window.getAbdeepWorkspaceDir = getAbdeepWorkspaceDir;
}
