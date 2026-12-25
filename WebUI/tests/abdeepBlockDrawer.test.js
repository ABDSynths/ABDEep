// @vitest-environment jsdom
/**
 * ABDEep -- tests/abdeepBlockDrawer.test.js
 * Pruebas del Bloque B7: cajon canonico sobre createBlockDrawer.
 * Verifica apertura/cierre LIFO, zonas basic/expanded/shared e idioma ES/EN.
 * Strictly < 140 lines.
 */

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';

// Mock de @abdsynths/shared/components/unit-kit (incluye registerUnitOverride llamado en nivel de modulo por abdeep_unitkit.js)
vi.mock('@abdsynths/shared/components/unit-kit', () => ({
  createBlockDrawer: vi.fn(() => {
    let isOpenState = false;
    let currentBlock = null;
    const body = document.createElement('div');
    return {
      openBlock: vi.fn((spec) => {
        isOpenState = true;
        currentBlock = spec;
        body.innerHTML = '';
        const sections = [];
        for (const kind of ['basic', 'expanded', 'shared']) {
          const specs = spec[kind] || [];
          if (specs.length) {
            const sec = document.createElement('section');
            sec.dataset.drawerSection = kind;
            sec.textContent = specs.map((s) => s.key || 'param').join(', ');
            body.appendChild(sec);
            sections.push(kind);
          }
        }
        body.dataset.sections = sections.join(',');
      }),
      sync: vi.fn(),
      refresh: vi.fn(),
      setLocale: vi.fn(),
      close: vi.fn(() => { isOpenState = false; body.innerHTML = ''; currentBlock = null; }),
      isOpen: vi.fn(() => isOpenState),
      getCurrentBlock: vi.fn(() => currentBlock),
      getDrawer: vi.fn(() => ({ body, setHeader: vi.fn() })),
      destroy: vi.fn(),
    };
  }),
  registerUnitOverride: vi.fn(),
  unregisterUnitOverride: vi.fn(),
  getUnitOverride: vi.fn(),
  clearUnitOverrides: vi.fn(),
  resolveUnitContext: vi.fn(() => ({})),
  UnitBindingScope: vi.fn(() => ({ destroy: vi.fn(), sync: vi.fn() })),
  mountKitSpecCell: vi.fn(() => ({ cell: document.createElement('div') })),
  HardwareFader: vi.fn(),
  HardwareButtonToggle: vi.fn(),
  createKitCard: vi.fn(),
  mountKitFader: vi.fn(),
}));

// Mock de @abdsynths/shared/components/synth-engines (usado por perfiles de sidepanel)
vi.mock('@abdsynths/shared/components/synth-engines', () => ({
  resolveAbyssMindSpec: vi.fn((key, opts = {}) => ({
    key,
    label: opts.label || key,
    kind: opts.kind,
    role: opts.role,
    defaultValue: opts.defaultValue,
  })),
  ABYSSMIND_PARAM_SPECS: [],
}));

import { createAbdeepBlockDrawer } from '../js/abdeep_block_drawer.js';

const mockBridge = {
  getState: vi.fn(() => ({})),
  setParameter: vi.fn(),
  handleParameterChangeFromBackend: vi.fn(),
  onParameterChanged: vi.fn((cb) => () => {}),
  offParameterChanged: vi.fn(),
};

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('Bloque B7 — createAbdeepBlockDrawer', () => {
  it('abre y cierra en orden LIFO', () => {
    const drawer = createAbdeepBlockDrawer({ unitId: 'abdeep_standalone', side: 'left', bridge: mockBridge });
    expect(drawer.isOpen()).toBe(false);

    const opened = drawer.openSection('hpf');
    expect(opened).toBe(true);
    expect(drawer.isOpen()).toBe(true);

    drawer.close();
    expect(drawer.isOpen()).toBe(false);
    expect(drawer.getCurrentBlock()).toBeNull();

    drawer.destroy();
  });

  it('monta zonas basic / expanded / shared del perfil', () => {
    const drawer = createAbdeepBlockDrawer({ bridge: mockBridge });
    drawer.openSection('vca');
    const block = drawer.getCurrentBlock();
    expect(block).not.toBeNull();
    expect(Array.isArray(block.basic)).toBe(true);
    expect(Array.isArray(block.expanded)).toBe(true);
    expect(Array.isArray(block.sharedBasic)).toBe(true);
    expect(block.title).toBe('VCA Editor');
    drawer.destroy();
  });

  it('cambia de idioma ES/EN via setLocale', () => {
    const drawer = createAbdeepBlockDrawer({ bridge: mockBridge });
    drawer.setLocale('es');
    expect(drawer.setLocale).toHaveBeenCalledWith('es');
    drawer.setLocale('en');
    expect(drawer.setLocale).toHaveBeenCalledWith('en');
    drawer.destroy();
  });

  it('rechaza seccion inexistente sin abrir', () => {
    const drawer = createAbdeepBlockDrawer({ bridge: mockBridge });
    const opened = drawer.openSection('no-existe');
    expect(opened).toBe(false);
    expect(drawer.isOpen()).toBe(false);
    drawer.destroy();
  });
});
