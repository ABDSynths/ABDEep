// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initAbdeepHpfPilot, initAbdeepVcaPilot, initAbdeepVcfPilot } from '../js/abdeep_live_hpf_pilot.js';
import { bindUnitKitSidePanel } from '../js/abdeep_live_sidepanel_bridge.js';

describe('T5.5 Wave 3 (HPF, VCA & VCF Pilots): Hardware Faders, Tune SVG, Sync & Side-Panel', () => {
  afterEach(() => {
    delete window.buildTooltipParamMeta;
    document.body.innerHTML = '';
  });

  it('mounts DM12 hardware fader (no inline readout), compact button, bidirectional sync & live tooltip', () => {
    const hpfEl = document.createElement('div');
    hpfEl.className = 'module';
    hpfEl.id = 'hpf-section';
    document.body.appendChild(hpfEl);

    window.buildTooltipParamMeta = () => ({
      hpf_cutoff: {
        name: 'HPF CUTOFF',
        nrpn: 'NRPN 0:18',
        byteOffset: 18,
        region: 'HPF',
        type: 'value',
        desc: '20 Hz to 2.4 kHz',
      },
      hpf_boost_enable: {
        name: 'HPF BASS BOOST',
        nrpn: 'NRPN 0:19',
        byteOffset: 19,
        region: 'HPF',
        type: 'switch',
        desc: 'Low-end boost toggle',
      },
    });

    const parameterCache = { hpf_cutoff: 0, hpf_boost_enable: 0 };
    const listeners = [];
    const bridge = {
      parameterCache,
      setParameter: vi.fn((id, val) => { parameterCache[id] = val; }),
      handleParameterChangeFromBackend: vi.fn((id, val) => {
        parameterCache[id] = val;
        listeners.forEach((fn) => fn(id, val));
      }),
      onParameterChanged: (fn) => { listeners.push(fn); },
      offParameterChanged: vi.fn(),
    };

    const pilot = initAbdeepHpfPilot(hpfEl, { bridge });
    expect(pilot).not.toBeNull();
    expect(hpfEl.classList.contains('abdeep-unitkit-module')).toBe(true);
    expect(hpfEl.querySelector('#hpf-edit-btn')).not.toBeNull();

    // Hardware fader + NO inline readout
    const slider = hpfEl.querySelector('[data-param-id="hpfCutoff"] .v-slider.abd-hw-fader');
    expect(slider).not.toBeNull();
    expect(slider.querySelector('.handle')).not.toBeNull();
    expect(hpfEl.querySelector('.abd-kit-val')).toBeNull();

    // Compact BOOST OFF / BOOST ON toggle button
    const boostBtn = hpfEl.querySelector('[data-param-id="hpfBassBoost"] .abd-hw-toggle-btn');
    expect(boostBtn).not.toBeNull();
    expect(boostBtn.textContent).toBe('BOOST OFF');

    // Click BOOST button in card -> updates bridge & notifies side-panel
    boostBtn.click();
    expect(bridge.setParameter).toHaveBeenCalledWith('hpf_boost_enable', 1);
    expect(bridge.handleParameterChangeFromBackend).toHaveBeenCalledWith('hpf_boost_enable', 1);
    expect(boostBtn.textContent).toBe('BOOST ON');
    expect(boostBtn.classList.contains('is-active')).toBe(true);

    // Side-panel turns BOOST OFF -> syncs back into #hpf-section card button
    bridge.handleParameterChangeFromBackend('hpf_boost_enable', 0);
    expect(boostBtn.textContent).toBe('BOOST OFF');
    expect(boostBtn.classList.contains('is-active')).toBe(false);

    // Side-panel / backend updates hpf_cutoff -> updates fader handle position
    bridge.handleParameterChangeFromBackend('hpf_cutoff', 1);
    expect(parseFloat(slider.getAttribute('aria-valuenow'))).toBeGreaterThan(0.95);

    // Rich technical tooltip shows live Hz value + NRPN + SysEx byte on interaction
    const cutoffCell = hpfEl.querySelector('[data-param-id="hpfCutoff"]');
    cutoffCell.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 60, clientY: 80 }));
    const popup = document.querySelector('.abd-kit-tooltip');
    expect(popup).not.toBeNull();
    expect(popup.classList.contains('is-visible')).toBe(true);
    expect(popup.textContent).toContain('HPF CUTOFF');
    expect(popup.textContent).toContain('NRPN 0:18');
    expect(popup.textContent).toContain('b[18]');
    expect(popup.querySelector('.abd-kit-tt-live-val')?.textContent).toContain('2.4 kHz');

    pilot.destroy();
  });

  it('mounts DM12 VCA section with TRANSPARENT/BALLSY toggle, LEVEL fader, sync & live tooltip', () => {
    const vcaEl = document.createElement('div');
    vcaEl.className = 'module';
    vcaEl.id = 'vca-section';
    document.body.appendChild(vcaEl);

    window.buildTooltipParamMeta = () => ({
      vca_level: {
        name: 'VCA LEVEL',
        nrpn: 'NRPN 0:80',
        byteOffset: 80,
        region: 'VCA',
        type: 'value',
        desc: '0=silent...255=full',
      },
      vca_mode: {
        name: 'VCA MODE',
        nrpn: 'NRPN 0:81',
        byteOffset: 81,
        region: 'VCA',
        type: 'switch',
        desc: 'Transparent or Ballsy',
      },
    });

    const parameterCache = { vca_level: 1, vca_mode: 0 };
    const listeners = [];
    const bridge = {
      parameterCache,
      setParameter: vi.fn((id, val) => { parameterCache[id] = val; }),
      handleParameterChangeFromBackend: vi.fn((id, val) => {
        parameterCache[id] = val;
        listeners.forEach((fn) => fn(id, val));
      }),
      onParameterChanged: (fn) => { listeners.push(fn); },
      offParameterChanged: vi.fn(),
    };

    const pilot = initAbdeepVcaPilot(vcaEl, { bridge });
    expect(pilot).not.toBeNull();
    expect(vcaEl.querySelector('#vca-edit-btn')).not.toBeNull();
    expect(vcaEl.querySelector('.abd-kit-block-expand')).toBeNull();
    expect(vcaEl.querySelector('[data-param-id="vcaEnvDepth"]')).toBeNull();

    const modeBtn = vcaEl.querySelector('[data-param-id="vcaMode"] .abd-hw-toggle-btn.vca-mode-btn');
    expect(modeBtn).not.toBeNull();
    expect(modeBtn.textContent).toBe('TRANSPARENT');

    modeBtn.click();
    expect(bridge.setParameter).toHaveBeenCalledWith('vca_mode', 1);
    expect(modeBtn.textContent).toBe('BALLSY');
    expect(modeBtn.classList.contains('is-active')).toBe(true);

    bridge.handleParameterChangeFromBackend('vca_mode', 0);
    expect(modeBtn.textContent).toBe('TRANSPARENT');

    const slider = vcaEl.querySelector('[data-param-id="level"] .v-slider.abd-hw-fader');
    expect(slider).not.toBeNull();
    expect(vcaEl.querySelector('.abd-kit-val')).toBeNull();

    const levelCell = vcaEl.querySelector('[data-param-id="level"]');
    levelCell.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 60, clientY: 80 }));
    const popup = document.querySelector('.abd-kit-tooltip');
    expect(popup).not.toBeNull();
    expect(popup.textContent).toContain('VCA LEVEL');
    expect(popup.textContent).toContain('NRPN 0:80');
    expect(popup.textContent).toContain('b[80]');
    expect(popup.querySelector('.abd-kit-tt-live-val')?.textContent).toContain('dB');

    pilot.destroy();
  });

  it('mounts UnitKit v2 extended controls inside <side-panel> VCA Editor with live tooltip & drawPanelGraphic sync', () => {
    const container = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, container);

    window.drawPanelGraphic = vi.fn();
    window.buildTooltipParamMeta = () => ({
      vca_vel_sens: {
        name: 'VCA VEL SENS',
        nrpn: 'NRPN 0:82',
        byteOffset: 82,
        region: 'VCA',
        type: 'value',
        desc: 'Velocity sensitivity',
      },
    });

    const parameterCache = { vca_mode: 0, vca_level: 1, vca_env_depth: 1, vca_vel_sens: 0.4, vca_pan_spread: 0.5 };
    const listeners = [];
    const bridge = {
      parameterCache,
      setParameter: vi.fn((id, val) => { parameterCache[id] = val; }),
      handleParameterChangeFromBackend: vi.fn((id, val) => {
        parameterCache[id] = val;
        listeners.forEach((fn) => fn(id, val));
      }),
      onParameterChanged: (fn) => { listeners.push(fn); },
      offParameterChanged: vi.fn(),
    };

    const session = bindUnitKitSidePanel('vca', container, titleEl, { bridge });
    expect(session).not.toBeNull();
    expect(titleEl.innerText).toBe('VCA Editor');
    expect(container.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(4);
    expect(container.querySelector('.abd-kit-val')).toBeNull();

    const modeBtn = container.querySelector('[data-param-id="vcaMode"] .abd-hw-toggle-btn.vca-mode-btn');
    modeBtn.click();
    expect(bridge.setParameter).toHaveBeenCalledWith('vca_mode', 1);
    expect(window.drawPanelGraphic).toHaveBeenCalled();

    const velCell = container.querySelector('[data-param-id="vcaVelSens"]');
    velCell.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 60, clientY: 80 }));
    const popup = document.querySelector('.abd-kit-tooltip');
    expect(popup).not.toBeNull();
    expect(popup.textContent).toContain('VCA VEL SENS');
    expect(popup.textContent).toContain('NRPN 0:82');
    expect(popup.textContent).toContain('b[82]');
    expect(popup.querySelector('.abd-kit-tt-live-val')?.textContent).not.toBe('');

    session.destroy();
    delete window.drawPanelGraphic;
  });

  it('mounts VCF 5-fader front module with 2-state tune SVG button and reactive VCF Filter Editor side-panel', async () => {
    const vcfEl = document.createElement('div');
    vcfEl.className = 'module';
    vcfEl.id = 'vcf-section';
    document.body.appendChild(vcfEl);

    const parameterCache = {
      vcf_model: 0, vcf_moog_submode: 0, vcf_korg_submode: 0, vcf_pole_mode: 1,
      vcf_env_polarity: 1, vcf_lfo_select: 0, vcf_cutoff: 0.5, vcf_resonance: 0.2,
      vcf_env_depth: 0.375, vcf_env_vel: 0, vcf_lfo_depth: 0.1, vcf_key_tracking: 0.25,
      vcf_pitch_bend: 0, vcf_aftertouch_lfo: 0, vcf_modwheel_lfo: 0,
    };
    const listeners = [];
    const bridge = {
      parameterCache,
      setParameter: vi.fn((id, val) => { parameterCache[id] = val; }),
      handleParameterChangeFromBackend: vi.fn((id, val) => {
        parameterCache[id] = val;
        listeners.forEach((fn) => fn(id, val));
      }),
      onParameterChanged: (fn) => { listeners.push(fn); },
      offParameterChanged: vi.fn(),
    };

    const front = initAbdeepVcfPilot(vcfEl, { bridge });
    expect(front).not.toBeNull();
    expect(vcfEl.classList.contains('is-fader-row')).toBe(true);
    expect(vcfEl.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(5);

    const editBtn = vcfEl.querySelector('#vcf-edit-btn');
    expect(editBtn).not.toBeNull();
    expect(editBtn.querySelector('svg')).not.toBeNull();
    expect(editBtn.classList.contains('is-active')).toBe(false);

    vcfEl.classList.add('module-editing-active');
    await Promise.resolve();
    expect(editBtn.classList.contains('is-active')).toBe(true);

    // Side-panel VCF Filter Editor
    const panelContainer = document.createElement('div');
    const titleEl = document.createElement('span');
    document.body.append(titleEl, panelContainer);
    window.drawPanelGraphic = vi.fn();

    const side = bindUnitKitSidePanel('vcf', panelContainer, titleEl, { bridge });
    expect(side).not.toBeNull();
    expect(titleEl.innerText).toBe('VCF Filter Editor');
    expect(panelContainer.querySelectorAll('.v-slider.abd-hw-fader')).toHaveLength(9);
    expect(panelContainer.querySelectorAll('.abdeep-sidepanel-choice-row .abd-segmented__label')).toHaveLength(0);

    const findGroupByHeading = (h) => Array.from(panelContainer.querySelectorAll('.abdeep-sidepanel-group'))
      .find((g) => g.querySelector('.panel-section-title')?.textContent === h);

    const moogGrp = findGroupByHeading('Moog Filter Type');
    const korgGrp = findGroupByHeading('Korg Filter Type');
    expect(moogGrp.hidden).toBe(true);
    expect(korgGrp.hidden).toBe(true);

    // Switch VCF Model -> Moog (normalized 0.5)
    const modelButtons = panelContainer.querySelectorAll('[data-param-id="vcfModel"] button');
    expect(modelButtons).toHaveLength(3);
    modelButtons[1].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('vcf_model', 0.5);
    expect(moogGrp.hidden).toBe(false);
    expect(korgGrp.hidden).toBe(true);

    // Switch VCF Model -> Korg (normalized 1.0)
    modelButtons[2].click();
    expect(bridge.setParameter).toHaveBeenCalledWith('vcf_model', 1);
    expect(moogGrp.hidden).toBe(true);
    expect(korgGrp.hidden).toBe(false);

    side.destroy();
    front.destroy();
    delete window.drawPanelGraphic;
  });
});
