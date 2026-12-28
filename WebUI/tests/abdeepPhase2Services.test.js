// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { THEME_FAMILIES } from '../../../ABDShared/Components/Theme/themeCatalog.js';
import { getLocale, setLocale, t } from '../js/i18n/index.js';
import { createAbdeepHistory } from '../js/abdeep_history.js';
import { createAbdeepHardwareSync } from '../js/abdeep_hardware_sync.js';
import { createAbdeepNotices } from '../js/abdeep_notices.js';
import { createAbdeepSettingsController } from '../js/abdeep_settings_modal.js';

function fakeNotices() {
  return {
    success: vi.fn(), warn: vi.fn(), error: vi.fn(), info: vi.fn(),
    list: () => [], destroy: vi.fn(),
  };
}

afterEach(() => {
  setLocale('en');
  localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.removeAttribute('lang');
  document.body.innerHTML = '';
});

describe('ABDEep Fase 2 -- i18n ES/EN', () => {
  it('switches live locale, persists it and translates the navbar keys', () => {
    expect(getLocale()).toBe('en');
    expect(t('navbar.file')).toBe('File');

    expect(setLocale('es')).toBe('es');
    expect(getLocale()).toBe('es');
    expect(t('navbar.file')).toBe('Archivo');
    expect(t('navbar.settings')).toBe('Ajustes...');
    expect(localStorage.getItem('abdsynths.locale')).toBe('es');
    expect(document.documentElement.lang).toBe('es');

    setLocale('en');
    expect(t('navbar.file')).toBe('File');
    expect(setLocale('fr')).toBe('en');
  });
});

describe('ABDEep Fase 2 -- shared Undo/Redo history', () => {
  it('deduplicates a coalesced edit and restores snapshots on undo/redo', () => {
    let value = 1;
    const restore = vi.fn((raw) => { value = JSON.parse(raw).v; });
    const history = createAbdeepHistory({
      capture: () => JSON.stringify({ v: value }),
      restore,
      maxSteps: 50,
      coalesceMs: 350,
    });
    history.init();

    value = 2;
    expect(history.record('drag', 'cutoff')).toBe(true);
    value = 3;
    expect(history.record('drag', 'cutoff')).toBe(true);
    expect(history.undoStack).toHaveLength(1);

    history.undo();
    expect(value).toBe(1);
    expect(history.manager.getStatus().canRedo).toBe(true);

    history.redo();
    expect(value).toBe(3);
    expect(restore).toHaveBeenCalledTimes(2);
  });

  it('keeps separate steps for different coalesce keys', () => {
    let value = 1;
    const history = createAbdeepHistory({
      capture: () => String(value),
      restore: (raw) => { value = Number(raw); },
      coalesceMs: 350,
    });
    history.init();
    value = 2; history.record('a', 'one');
    value = 3; history.record('b', 'two');
    expect(history.undoStack).toHaveLength(2);
    history.undo();
    expect(value).toBe(2);
  });
});

describe('ABDEep Fase 2 -- hardware sync store', () => {
  it('installs the FSM into the env and suppresses echoed local writes', () => {
    const env = {};
    const store = createAbdeepHardwareSync({ env });
    expect(env.hardwareSyncStore).toBe(store);
    expect(env.abdeepHardwareSync).toBe(store);
    expect(store.getConnectionState()).toBe('disconnected');

    store.setConnectionState('connected');
    expect(store.getConnectionState()).toBe('connected');

    store.markLocalWrite('cutoff', 0.5);
    expect(store.shouldSuppressEcho('cutoff', 0.5)).toBe(true);
    expect(store.shouldSuppressEcho('cutoff', 0.9)).toBe(false);
    expect(createAbdeepHardwareSync({ env })).toBe(store);
  });
});

describe('ABDEep Fase 2 -- notice service', () => {
  it('pushes, deduplicates and dismisses notices', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const notices = createAbdeepNotices({ host, autoHideMs: 0 });

    notices.info('Workspace ready');
    notices.info('Workspace ready');
    notices.error('Disk write failed');
    const list = notices.list();
    expect(list).toHaveLength(2);
    expect(list[0].count).toBe(2);
    expect(list[1].severity).toBe('error');

    expect(notices.dismiss(list[0].id)).toBe(true);
    expect(notices.list()).toHaveLength(1);
    notices.destroy();
    expect(host.querySelector('.abd-notices')).toBeNull();
  });
});

describe('ABDEep Fase 2 -- GlobalSettingsModal controller', () => {
  function build(options = {}) {
    let captured = null;
    const factory = vi.fn((opts) => {
      captured = opts;
      return { open: vi.fn(), close: vi.fn(), destroy: vi.fn() };
    });
    const notices = fakeNotices();
    const ctrl = createAbdeepSettingsController({ ...options, modalFactory: factory, notices });
    return { ctrl, notices, options: () => captured, factory };
  }

  it('wires locale, theme, workspace and banks root callbacks', async () => {
    const env = {};
    const { ctrl, notices, options } = build({ env, pickBanksRootDir: async () => '/suite/Banks' });
    ctrl.open();
    const opts = options();

    opts.onLocaleChange('es');
    expect(getLocale()).toBe('es');
    opts.onLocaleChange('en');

    opts.onThemeFamilyChange('juno');
    expect(document.documentElement.getAttribute('data-theme')).toBe('juno-dark');
    opts.onSchemeChange('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('juno-light');

    opts.onCommit({ workingDirectory: '/repo/presets' });
    expect(localStorage.getItem('abdsynths.workspaceDir')).toBe('/repo/presets');
    expect(env.__abdeepWorkspaceDir).toBe('/repo/presets');

    expect(await opts.pickBanksRootDir()).toBe('/suite/Banks');
    opts.onBanksRootChange('/suite/Banks');
    expect(localStorage.getItem('abdsynths.banksRootDir')).toBe('/suite/Banks');
    expect(notices.success).toHaveBeenCalledTimes(1);
    expect(ctrl.getState()).toMatchObject({ workingDirectory: '/repo/presets', banksRootDir: '/suite/Banks' });
  });

  it('reports an explicit warning when no folder picker exists (no silent IndexedDB fallback)', async () => {
    const { notices, options } = build({ env: {} });
    const picked = await options().pickBanksRootDir();
    expect(picked).toBe('');
    expect(notices.warn).toHaveBeenCalledTimes(1);
  });

  it('opens the real shared modal with workspace, audio and 20 theme families', () => {
    const ctrl = createAbdeepSettingsController({ env: {}, notices: fakeNotices() });
    ctrl.open();
    const dialog = document.querySelector('#abdeep-global-settings-dialog');
    expect(dialog).not.toBeNull();
    expect(dialog.querySelector('#abd-set-workdir')).not.toBeNull();
    expect(dialog.querySelector('#abd-set-locale')).not.toBeNull();
    expect(dialog.querySelectorAll('#abd-set-theme option')).toHaveLength(THEME_FAMILIES.length);
    ctrl.destroy();
  });
});
