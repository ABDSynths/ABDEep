/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_osc.js
 * Declarative <side-panel> control groups for OSC 1 & OSC 2 Editors on UnitKit v2.
 * Strictly < 115 lines. Zero emojis. ESLint clean.
 */

const PM_SOURCES = ['LFO 1', 'LFO 2', 'ENV 1', 'ENV 2', 'ENV 3', 'LFO 1 (Uni)', 'LFO 2 (Uni)'];
const PWM_SOURCES = ['Manual', 'LFO 1', 'LFO 2', 'ENV 1', 'ENV 2', 'ENV 3'];
const RANGES = ["16'", "8'", "4'"];

export function buildOscSidePanelProfile(unitNum = 1) {
  if (unitNum === 2) {
    return {
      title: 'OSC 2 Editor',
      region: 'OSC 2',
      watchApvts: [
        'osc2_range', 'osc_sync_enable', 'osc2_pm_source', 'osc2_tpm_source',
        'osc2_pitch_mod', 'osc2_tone_mod', 'osc2_pitch', 'osc2_level',
        'osc2_aftertouch_pitch', 'osc2_modwheel_pitch',
      ],
      getGroups() {
        return [
          {
            heading: 'OSC 2 Pitch Range',
            className: 'abdeep-sidepanel-choice-row',
            specs: [{ key: 'osc2Range', kind: 'segmented', role: 'choice', label: '', defaultValue: 1, choices: RANGES }],
          },
          {
            heading: 'OSC Hard Sync',
            className: 'abdeep-sidepanel-switch-row',
            specs: [{ key: 'oscSync', role: 'boolean', label: 'Hard Sync', activeLabel: 'Hard Sync ON', inactiveLabel: 'Hard Sync OFF', defaultValue: 0 }],
          },
          {
            heading: 'P.Mod Source',
            className: 'abdeep-sidepanel-choice-row',
            specs: [{ key: 'osc2PmSource', kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: PM_SOURCES }],
          },
          {
            heading: 'Tone Mod Source',
            className: 'abdeep-sidepanel-choice-row',
            specs: [{ key: 'osc2TpmSource', kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: PWM_SOURCES }],
          },
          {
            heading: 'OSC 2 Faders',
            className: 'abdeep-sidepanel-fader-row',
            specs: [
              { key: 'osc2PitchMod', role: 'continuous', label: 'Pitch Mod', min: 0, max: 1, defaultValue: 0, size: 'sm' },
              { key: 'osc2ToneMod', role: 'continuous', label: 'Tone Mod', min: 0, max: 1, defaultValue: 0, size: 'sm' },
              { key: 'osc2Pitch', role: 'continuous', label: 'Pitch', unit: 'st', min: -12, max: 12, bipolar: true, defaultValue: 0, size: 'sm' },
            ],
          },
          {
            heading: '',
            className: 'abdeep-sidepanel-fader-row',
            specs: [
              { key: 'osc2Level', role: 'continuous', label: 'Level', min: 0, max: 1, defaultValue: 0.45, size: 'sm' },
              { key: 'osc2AftertouchPmod', role: 'continuous', label: 'Aft>Pmod', min: 0, max: 1, defaultValue: 0, size: 'sm' },
              { key: 'osc2ModwheelPmod', role: 'continuous', label: 'Whl>Pmod', min: 0, max: 1, defaultValue: 0, size: 'sm' },
            ],
          },
        ];
      },
    };
  }

  return {
    title: 'OSC 1 Editor',
    region: 'OSC 1',
    watchApvts: [
      'osc1_saw_enable', 'osc1_square_enable', 'osc1_range', 'osc1_pm_mode',
      'osc1_pm_source', 'osc1_pwm_source', 'osc_key_reset',
      'osc1_pitch_mod', 'osc1_pwm_amount', 'osc1_lfo_aftertouch', 'osc1_lfo_modwheel',
    ],
    getGroups() {
      return [
        {
          heading: 'OSC 1 Waveforms',
          className: 'abdeep-sidepanel-toggle-row',
          specs: [
            { key: 'osc1Saw', role: 'boolean', label: 'Sawtooth', activeLabel: 'Sawtooth ON', inactiveLabel: 'Sawtooth OFF', defaultValue: 1 },
            { key: 'osc1Pulse', role: 'boolean', label: 'Square', activeLabel: 'Square ON', inactiveLabel: 'Square OFF', defaultValue: 1 },
          ],
        },
        {
          heading: 'OSC 1 Pitch Range',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'osc1Range', kind: 'segmented', role: 'choice', label: '', defaultValue: 1, choices: RANGES }],
        },
        {
          heading: 'Pitch Mod Destination Mode',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'osc1PmMode', kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: ['OSC 1+2', 'OSC 1 Only'] }],
        },
        {
          heading: 'P.Mod Source',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'osc1PmSource', kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: PM_SOURCES }],
        },
        {
          heading: 'PWM Source',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'osc1PwmSource', kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: PWM_SOURCES }],
        },
        {
          heading: 'OSC Settings',
          className: 'abdeep-sidepanel-switch-row',
          specs: [{ key: 'oscKeyReset', role: 'boolean', label: 'Key Reset', activeLabel: 'Key Reset ON', inactiveLabel: 'Key Reset OFF', defaultValue: 0 }],
        },
        {
          heading: 'OSC 1 Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { key: 'osc1PitchMod', role: 'continuous', label: 'Pitch Mod', min: 0, max: 1, defaultValue: 0, size: 'sm' },
            { key: 'pulseWidth', role: 'continuous', label: 'PWM', min: 0.05, max: 0.95, defaultValue: 0.5, size: 'sm' },
            { key: 'osc1AftertouchPmod', role: 'continuous', label: 'Aft>Pmod', min: 0, max: 1, defaultValue: 0, size: 'sm' },
            { key: 'osc1ModwheelPmod', role: 'continuous', label: 'Whl>Pmod', min: 0, max: 1, defaultValue: 0, size: 'sm' },
          ],
        },
      ];
    },
  };
}
