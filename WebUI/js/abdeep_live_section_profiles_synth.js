/**
 * ABDEep -- js/abdeep_live_section_profiles_synth.js
 * Front-panel section profiles for bottom-row synthesis blocks (OSC, ENV).
 * Strictly < 150 lines. Zero emojis. ESLint clean.
 */

function envSpecs(prefix) {
  return [
    { key: prefix ? `${prefix}Attack` : 'attack', role: 'continuous', label: 'A', min: 0, max: 10, defaultValue: 0.01, unit: 's', size: 'md' },
    { key: prefix ? `${prefix}Decay` : 'decay', role: 'continuous', label: 'D', min: 0, max: 10, defaultValue: 0.3, unit: 's', size: 'md' },
    { key: prefix ? `${prefix}Sustain` : 'sustain', role: 'continuous', label: 'S', min: 0, max: 1, defaultValue: 0.8, unit: '%', size: 'md' },
    { key: prefix ? `${prefix}Release` : 'release', role: 'continuous', label: 'R', min: 0, max: 10, defaultValue: 0.4, unit: 's', size: 'md' },
  ];
}

export const SYNTH_SECTION_PROFILES = {
  osc: {
    elId: 'osc-section',
    editBtnId: 'osc-edit-btn',
    editTooltip: 'Open Oscillator detail editor',
    lcdTitle: 'OSC',
    layoutClass: 'is-inst-fader-row',
    watchApvts: [
      'osc1_pitch_mod', 'osc1_pwm_amount', 'osc2_pitch_mod',
      'osc2_tone_mod', 'osc2_pitch', 'osc2_level', 'noise_level',
    ],
    adaptBlock(block) {
      const i1 = (block.instances || []).find((i) => i.id === 'osc1');
      const i2 = (block.instances || []).find((i) => i.id === 'osc2');
      const m1 = new Map((i1?.basic || []).map((p) => [p.key, p]));
      const m2 = new Map((i2?.basic || []).map((p) => [p.key, p]));
      const noise = (block.sharedBasic || []).find((p) => p.key === 'noiseLevel');
      return {
        ...block,
        id: 'osc',
        title: 'Oscillators',
        instances: [
          {
            id: 'osc1', label: 'OSC 1', fullTitle: 'OSC 1', expanded: [],
            basic: [
              { ...m1.get('osc1PitchMod'), label: 'Pitch Mod', size: 'md' },
              { ...m1.get('pulseWidth'), label: 'PWM', when: undefined, size: 'md' },
              { ...noise, label: 'Noise', size: 'md' },
            ],
          },
          {
            id: 'osc2', label: 'OSC 2', fullTitle: 'OSC 2', expanded: [],
            basic: [
              { key: 'osc2PitchMod', role: 'continuous', label: 'Pitch Mod', min: 0, max: 1, defaultValue: 0, size: 'md' },
              { key: 'osc2ToneMod', role: 'continuous', label: 'Tone Mod', min: 0, max: 1, defaultValue: 0, size: 'md' },
              { ...m2.get('osc2Pitch'), label: 'Pitch', size: 'md' },
              { ...m2.get('osc2Level'), label: 'Level', size: 'md' },
              { ...noise, label: 'Noise', size: 'md' },
            ],
          },
        ],
        sharedBasic: [],
        expanded: [],
        sharedExpanded: [],
      };
    },
    postMount(el) {
      el.querySelectorAll('.abd-kit-inst-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const unitNum = btn.dataset.instanceId === 'osc2' ? 2 : 1;
          if (typeof window !== 'undefined') {
            window.panelEditState = window.panelEditState || {};
            window.panelEditState.panelActiveOsc = unitNum;
            if (window.panelEditState.currentPanelMode === 'OSC') {
              window.syncDetailPanelControls?.();
              window.drawPanelGraphic?.();
            }
          }
        });
      });
    },
  },
  env: {
    elId: 'env-section',
    editBtnId: 'env-edit-btn',
    editTooltip: 'Open Envelope detail editor',
    lcdTitle: 'ENV',
    layoutClass: 'is-inst-fader-row',
    watchApvts: [
      'env1_attack', 'env1_decay', 'env1_sustain', 'env1_release',
      'env2_attack', 'env2_decay', 'env2_sustain', 'env2_release',
      'env3_attack', 'env3_decay', 'env3_sustain', 'env3_release',
    ],
    createBlock() {
      return {
        id: 'env',
        title: 'Envelopes',
        instances: [
          { id: 'env1', label: 'VCA', fullTitle: 'VCA Env', expanded: [], basic: envSpecs('') },
          { id: 'env2', label: 'VCF', fullTitle: 'VCF Env', expanded: [], basic: envSpecs('env2') },
          { id: 'env3', label: 'MOD', fullTitle: 'MOD Env', expanded: [], basic: envSpecs('env3') },
        ],
        sharedBasic: [],
        expanded: [],
        sharedExpanded: [],
      };
    },
    postMount(el) {
      el.querySelectorAll('.abd-kit-inst-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.instanceId;
          const unitNum = id === 'env3' ? 3 : id === 'env2' ? 2 : 1;
          if (typeof window !== 'undefined') {
            window.panelEditState = window.panelEditState || {};
            window.panelEditState.panelActiveEnv = unitNum;
            if (window.panelEditState.currentPanelMode === 'ENV') {
              window.syncDetailPanelControls?.();
              window.drawPanelGraphic?.();
            }
          }
        });
      });
    },
  },
};
