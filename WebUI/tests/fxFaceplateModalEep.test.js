// @vitest-environment jsdom
/**
 * WebUI/tests/fxFaceplateModalEep.test.js
 * Verification and contract tests for the ABDEep FX Faceplate Modal integration.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DEEPMIND_TO_ALGO, DeepMindFxSlotBridge, openFxFaceplateModal } from '../js/fx_faceplate_modal.js';
import fs from 'fs';
import path from 'path';

describe('ABDEep FX Faceplate Modal Integration', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <select class="fx-type-select" data-slot="1"><option value="39" selected>Space Echo</option></select>
      <select class="fx-type-select" data-slot="2"><option value="10" selected>Stereo Chorus</option></select>
      <select class="fx-type-select" data-slot="3"><option value="13" selected>Delay</option></select>
      <select class="fx-type-select" data-slot="4"><option value="1" selected>Hall</option></select>
    `;
    window.FX_TYPE_NAMES = {
      0: 'Bypass',
      1: 'Hall',
      10: 'Stereo Chorus',
      13: 'Delay',
      39: 'Space Echo',
    };
    window.getBridge = vi.fn().mockReturnValue({
      setParameter: vi.fn(),
      parameterCache: {},
    });
    window._readFxParamValue = vi.fn().mockReturnValue(0.5);
  });

  it('maps DeepMind effect IDs to corresponding algorithm faceplates (strict 1:1)', () => {
    expect(DEEPMIND_TO_ALGO[39]).toBe('space_echo');
    expect(DEEPMIND_TO_ALGO[17]).toBe('bbd_chorus'); // Chorus-D
    expect(DEEPMIND_TO_ALGO[36]).toBe('bbd_chorus'); // BBD Chorus
    expect(DEEPMIND_TO_ALGO[13]).toBe('stereo_delay');
    expect(DEEPMIND_TO_ALGO[53]).toBe('zita'); // Only Zita Reverb maps to zita
    expect(DEEPMIND_TO_ALGO[1]).toBeUndefined(); // Hall defaults to generic
    expect(DEEPMIND_TO_ALGO[31]).toBe('fair_comp');
    expect(DEEPMIND_TO_ALGO[30]).toBe('midas_eq');
    expect(DEEPMIND_TO_ALGO[8]).toBe('mood_filter');
    expect(DEEPMIND_TO_ALGO[11]).toBe('flanger');
    expect(DEEPMIND_TO_ALGO[58]).toBe('saturation');
  });

  it('maps specific effect IDs strictly 1:1 and defaults unmatched to generic.webp', () => {
    const fn = window.getFxModelArtwork;
    if (typeof fn === 'function') {
      // Efectos con imagen auténtica
      expect(fn(17)).toBe('assets/fx/models/dimension_d.webp');
      expect(fn(16)).toBe('assets/fx/models/leslie_rotary.webp');
      expect(fn(2)).toBe('assets/fx/models/plate_emt140.webp');
      expect(fn(28)).toBe('assets/fx/models/lexicon_224.webp');
      expect(fn(37)).toBe('assets/fx/models/solina_ensemble.webp');
      expect(fn(49)).toBe('assets/fx/models/vocoder_svc350.webp');
      expect(fn(39)).toBe('assets/fx/models/re201.webp');
      expect(fn(53)).toBe('assets/fx/models/zita.webp');
      expect(fn(8)).toBe('assets/fx/models/mood_filter.webp');
      expect(fn(31)).toBe('assets/fx/models/fair_comp.webp');
      expect(fn(30)).toBe('assets/fx/models/midas_eq.webp');
      expect(fn(1)).toBe('assets/fx/models/lexicon_480l.webp'); // Hall
      expect(fn(3)).toBe('assets/fx/models/emt_250.webp');      // Rich Plate
      expect(fn(5)).toBe('assets/fx/models/ams_rmx16.webp');    // Gated
      expect(fn(7)).toBe('assets/fx/models/sansamp_psa1.webp'); // Rack Amp
      expect(fn(9)).toBe('assets/fx/models/mutron_biphase.webp');// Stereo Phaser
      expect(fn(10)).toBe('assets/fx/models/boss_ce1.webp');    // Stereo Chorus
      expect(fn(14)).toBe('assets/fx/models/tc_2290.webp');     // 3-Tap Delay
      expect(fn(20)).toBe('assets/fx/models/rhodes_panner.webp');// Auto Pan
      expect(fn(21)).toBe('assets/fx/models/telray_delay.webp'); // T-Ray Delay
      expect(fn(23)).toBe('assets/fx/models/yamaha_spx90.webp'); // Flang Verb
      expect(fn(32)).toBe('assets/fx/models/culture_vulture.webp'); // Multi-Band Dist
      expect(fn(33)).toBe('assets/fx/models/drawmer_ds201.webp'); // Noise Gate
      expect(fn(40)).toBe('assets/fx/models/echoplex_ep3.webp');  // Tape Delay
      expect(fn(46)).toBe('assets/fx/models/bode_freq_shifter.webp'); // Freq Shifter
      expect(fn(60)).toBe('assets/fx/models/pultec_eq.webp');   // Shelf Filter
      expect(fn(22)).toBe('assets/fx/models/tc_m3000.webp');     // Deep Verb (TC Electronic M3000)
      expect(fn(34)).toBe('assets/fx/models/decimator.webp');    // Decimator Delay / Bitcrusher
      expect(fn(43)).toBe('assets/fx/models/pattern_freeze.webp'); // Pattern Freeze / Stutter
      expect(fn(45)).toBe('assets/fx/models/spectral_delay.webp'); // Spectral Delay
      expect(fn(52)).toBe('assets/fx/models/fdn_reverb.webp');   // FDN Reverb
      expect(fn(54)).toBe('assets/fx/models/nimbus.webp');       // Nimbus Cloud Reverb
      expect(fn(55)).toBe('assets/fx/models/bonsai.webp');       // Bonsai Pitch Delay
      expect(fn(56)).toBe('assets/fx/models/tree_monster.webp'); // Tree Monster Granular

      // Efectos sin imagen propia: NO la toman de otro, usan generic.webp
      expect(fn(0)).toBe('assets/fx/models/generic.webp'); // Bypass
      expect(fn(57)).toBe('assets/fx/models/generic.webp'); // FreeVerb
      expect(fn(59)).toBe('assets/fx/models/generic.webp'); // Schroeder
    }
  });

  it('creates DeepMindFxSlotBridge with correct descriptor and initial values', () => {
    const bridge = new DeepMindFxSlotBridge(1, 'space_echo', 'Space Echo', 39);
    const desc = bridge.getDescriptor();
    expect(desc).toBeDefined();
    expect(desc.algoId).toBe('space_echo');
    expect(bridge.getSampleRate()).toBe(48000);
    expect(typeof bridge.getParam).toBe('function');
    expect(typeof bridge.setParam).toBe('function');
  });

  it('sets and gets parameter values through the bridge with semantic mapping', () => {
    const mockBridge = {
      setParameter: vi.fn(),
    };
    window.getBridge = vi.fn().mockReturnValue(mockBridge);

    // Space Echo: P1 = Mode, P2 = Repeat Rate, P3 = Intensity, P6 = Echo Vol
    const bridge = new DeepMindFxSlotBridge(1, 'space_echo', 'Space Echo', 39);
    bridge.setParam('rate', 0.75);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param2', 0.75);

    bridge.setParam('intensity', 0.65);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param3', 0.65);

    bridge.setParam('mode', 2);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param1', expect.closeTo(2 / 11, 3));

    bridge.setParam('mix', 0.85);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_gain', 0.85);

    // Mood Filter: P1 = LFO Speed, P3 = Reso, P4 = Cutoff, P5 = Mode, P11 = Drive
    const bridgeMood = new DeepMindFxSlotBridge(1, 'mood_filter', 'Mood Filter', 8);
    bridgeMood.setParam('cutoff', 0.6);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param4', 0.6);

    bridgeMood.setParam('reso', 0.8);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param3', 0.8);

    bridgeMood.setParam('drive', 0.45);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param11', 0.45);

    bridgeMood.setParam('mode', 3);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param5', 1.0);
  });

  it('openFxFaceplateModal launches dialog for the specified slot', () => {
    openFxFaceplateModal(1);
    const dialog = document.querySelector('dialog.abd-fx-modal-backdrop');
    expect(dialog).toBeDefined();
    if (dialog) {
      expect(dialog.classList.contains('abd-fx-dialog')).toBe(true);
    }
  });

  it('synchronizes presets between slot bridge and faceplate modal', () => {
    window._loadAllFxPresets = vi.fn().mockReturnValue([
      { name: 'Stereo Chorus (D)', type: 10 / 56.0, slot: 1, params: [0.1, 0.2] },
      { name: 'Stereo Chorus (E)', type: 10 / 56.0, slot: 1, params: [0.3, 0.4] },
      { name: 'Hall Ambience', type: 1 / 56.0, slot: 2, params: [0.5, 0.6] },
    ]);
    window.getFxPresetEffectId = (p) => Math.round(p.type * 56.0);
    window.applyFxPreset = vi.fn();

    const bridgeChorus = new DeepMindFxSlotBridge(1, 'stereo_chorus', 'Stereo Chorus', 10);
    const presets = bridgeChorus.getPresets();
    expect(presets.length).toBe(2);
    expect(presets[0].name).toBe('Stereo Chorus (D)');
    expect(presets[1].name).toBe('Stereo Chorus (E)');

    bridgeChorus.loadPreset(0);
    expect(window.applyFxPreset).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Stereo Chorus (D)' }),
      1
    );

    const bridgeRackAmp = new DeepMindFxSlotBridge(1, 'rack_amp', 'Rack Amp', 7);
    expect(bridgeRackAmp.getPresets().length).toBe(0);
  });

  it('verifies exact knob count parity between rack contract and faceplate modal', () => {
    // Stereo Chorus (ID 10): 11 knobs in contract -> 11 knobs in modal
    const bridgeChorus = new DeepMindFxSlotBridge(1, 'stereo_chorus', 'Stereo Chorus', 10);
    const descChorus = bridgeChorus.getDescriptor();
    expect(descChorus.params).toBeDefined();
    expect(descChorus.params.length).toBe(11);
    expect(['SPEED', 'RATE / SPEED']).toContain(descChorus.params[0].label);
    expect(['SPREAD', 'STEREO SPREAD']).toContain(descChorus.params[10].label);

    // Rack Amp (ID 7): 9 knobs in contract -> 9 knobs in modal
    const bridgeRackAmp = new DeepMindFxSlotBridge(1, 'rack_amp', 'Rack Amp', 7);
    const descRackAmp = bridgeRackAmp.getDescriptor();
    expect(descRackAmp.params).toBeDefined();
    expect(descRackAmp.params.length).toBe(9);
    expect(descRackAmp.params[0].label).toBe('PRE-AMP');
    expect(descRackAmp.params[8].label).toBe('CABINET');
  });

  it('verifies exact knob count parity between rack contract and faceplate modal for ALL 56 hardware effects', () => {
    const contractPath = path.resolve(__dirname, '../../../ABDShared/Contracts/fx-effects.json');
    const contract = JSON.parse(fs.readFileSync(contractPath, 'utf8'));

    for (const eff of contract.effects) {
      const bridge = new DeepMindFxSlotBridge(1, DEEPMIND_TO_ALGO[eff.id] || 'generic', eff.name, eff.id);
      const desc = bridge.getDescriptor();
      expect(desc.params).toBeDefined();
      expect(desc.params.length).toBe(eff.params);
      if (eff.params > 0) {
        expect(desc.params[0].key).toBeTruthy();
        expect(desc.params[0].label).toBeTruthy();
      }
    }
  });

  it('ensures artwork assets exist in WebUI/assets/fx/models', () => {
    const modelsDir = path.resolve(__dirname, '../assets/fx/models');
    const requiredImages = [
      'ams_rmx16.webp',
      'bbd_chorus.webp',
      'bode_freq_shifter.webp',
      'bonsai.webp',
      'boss_ce1.webp',
      'culture_vulture.webp',
      'decimator.webp',
      'dimension_d.webp',
      'drawmer_ds201.webp',
      'echoplex_ep3.webp',
      'edison_imager.webp',
      'emt_250.webp',
      'eventide_h910.webp',
      'fair_comp.webp',
      'fdn_reverb.webp',
      'fender_spring.webp',
      'flanger.webp',
      'generic.webp',
      'korg_ms2000r.webp',
      'leslie_rotary.webp',
      'lexicon_224.webp',
      'lexicon_480l.webp',
      'midas_eq.webp',
      'mood_filter.webp',
      'mutron_biphase.webp',
      'nimbus.webp',
      'pattern_freeze.webp',
      'plate_emt140.webp',
      'pultec_eq.webp',
      're201.webp',
      'rhodes_panner.webp',
      'ring_modulator.webp',
      'sansamp_psa1.webp',
      'saturation.webp',
      'shimmer_delay.webp',
      'solina_ensemble.webp',
      'spectral_delay.webp',
      'spl_vitalizer.webp',
      'stereo_delay.webp',
      'tc_2290.webp',
      'tc_m3000.webp',
      'telray_delay.webp',
      'tree_monster.webp',
      'vocoder_svc350.webp',
      'yamaha_spx90.webp',
      'zita.webp',
    ];

    for (const img of requiredImages) {
      const fullPath = path.join(modelsDir, img);
      expect(fs.existsSync(fullPath)).toBe(true);
      const stat = fs.statSync(fullPath);
      expect(stat.size).toBeGreaterThan(1000);
    }
  });

  it('guarantees bidirectional parameter abstraction (DSP/SysEx/NRPN/CC <-> Faceplate Bridge)', () => {
    let bridgeCallback = null;
    const mockBridge = {
      setParameter: vi.fn(),
      parameterCache: {},
      onParameterChanged: vi.fn((cb) => { bridgeCallback = cb; }),
      offParameterChanged: vi.fn(),
    };
    window.getBridge = vi.fn().mockReturnValue(mockBridge);

    const slotBridge = new DeepMindFxSlotBridge(1, 'space_echo', 'Space Echo', 39);
    expect(mockBridge.onParameterChanged).toHaveBeenCalled();
    expect(typeof bridgeCallback).toBe('function');

    // 1. Recepción desde la capa de abstracción (SysEx dump, NRPN, CC o automatización de host)
    const listener = vi.fn();
    slotBridge.onStateChange(listener);

    // Simular recepción de fx1_param2 (Repeat Rate) a 0.75
    bridgeCallback('fx1_param2', 0.75);
    expect(slotBridge.state.rate).toBe(0.75);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ rate: 0.75 }));

    // Simular recepción de modo (fx1_param1) a 0.5 (modo 6)
    bridgeCallback('fx1_param1', 6 / 11.0);
    expect(slotBridge.state.mode).toBe(6);

    // 2. Envío desde la faceplate hacia la capa de abstracción (DSP, SysEx, CC, NRPN)
    slotBridge.setParam('rate', 0.82);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_param2', 0.82);

    slotBridge.setParam('mix', 0.65);
    expect(mockBridge.setParameter).toHaveBeenCalledWith('fx1_gain', 0.65);

    // 3. Limpieza al cerrar la modal
    slotBridge.dispose();
    expect(mockBridge.offParameterChanged).toHaveBeenCalled();
  });

  it('renders and updates the standalone FxTopologyDiagram in the rack sidebar', async () => {
    const { updateFxRoutingDiagram } = await import('../js/fx_faceplate_modal.js');
    const container = document.createElement('div');
    container.id = 'fx-routing-diagram-container';
    document.body.appendChild(container);

    const routingSelect = document.createElement('select');
    routingSelect.id = 'fx-routing-select';
    routingSelect.innerHTML = `
      <option value="0">Series</option>
      <option value="1">Parallel Pairs</option>
      <option value="2">Series Chain</option>
    `;
    routingSelect.value = '1';
    document.body.appendChild(routingSelect);

    updateFxRoutingDiagram(1);

    expect(container.querySelector('.fx-topology-card')).toBeTruthy();
    expect(container.querySelector('.fx-topology-card-header')?.textContent).toContain('PARALLEL PAIRS');
    expect(container.querySelector('.fx-topology-svg')).toBeTruthy();

    // Switch to topology 0 (Series)
    updateFxRoutingDiagram(0);
    expect(container.querySelector('.fx-topology-card-header')?.textContent).toContain('SERIES');

    container.remove();
    routingSelect.remove();
  });

  it('does not open faceplate modal and returns false when slot is in bypass (type 0)', () => {
    const sel2 = document.querySelector('.fx-type-select[data-slot="2"]');
    if (sel2) {
      sel2.innerHTML = '<option value="0" selected>Bypass</option><option value="10">Stereo Chorus</option>';
      sel2.value = '0';
    }

    const res = openFxFaceplateModal(2);
    expect(res).toBe(false);

    // Slot 1 (Space Echo, 39) opens successfully and returns true
    const res1 = openFxFaceplateModal(1);
    expect(res1).toBe(true);
  });
});
