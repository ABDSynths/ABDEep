/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_osc.js
 * Declarative <side-panel> control groups for OSC 1 & OSC 2 projecting ABDShared SSOT.
 * Strictly < 90 lines. Zero emojis. ESLint clean.
 */

import { resolveAbyssMindSpec as spec } from '@abdsynths/shared/components/synth-engines';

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
          { heading: 'OSC 2 Pitch Range', className: 'abdeep-sidepanel-choice-row', specs: [spec('osc2Range', { kind: 'segmented', label: '' })] },
          { heading: 'OSC Hard Sync', className: 'abdeep-sidepanel-switch-row', specs: [spec('oscSync', { activeLabel: 'Hard Sync ON', inactiveLabel: 'Hard Sync OFF' })] },
          { heading: 'P.Mod Source', className: 'abdeep-sidepanel-choice-row', specs: [spec('osc2PmSource', { kind: 'segmented', label: '' })] },
          { heading: 'Tone Mod Source', className: 'abdeep-sidepanel-choice-row', specs: [spec('osc2TpmSource', { kind: 'segmented', label: '' })] },
          {
            heading: 'OSC 2 Faders',
            className: 'abdeep-sidepanel-fader-row',
            specs: [spec('osc2PitchMod', { size: 'sm' }), spec('osc2ToneMod', { size: 'sm' }), spec('osc2Pitch', { size: 'sm' })],
          },
          {
            heading: '',
            className: 'abdeep-sidepanel-fader-row',
            specs: [spec('osc2Level', { size: 'sm' }), spec('osc2AftertouchPmod', { size: 'sm' }), spec('osc2ModwheelPmod', { size: 'sm' })],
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
            spec('osc1Saw', { label: 'Sawtooth', activeLabel: 'Sawtooth ON', inactiveLabel: 'Sawtooth OFF' }),
            spec('osc1Pulse', { label: 'Square', activeLabel: 'Square ON', inactiveLabel: 'Square OFF' }),
          ],
        },
        { heading: 'OSC 1 Pitch Range', className: 'abdeep-sidepanel-choice-row', specs: [spec('osc1Range', { kind: 'segmented', label: '' })] },
        { heading: 'Pitch Mod Destination Mode', className: 'abdeep-sidepanel-choice-row', specs: [spec('osc1PmMode', { kind: 'segmented', label: '' })] },
        { heading: 'P.Mod Source', className: 'abdeep-sidepanel-choice-row', specs: [spec('osc1PmSource', { kind: 'segmented', label: '' })] },
        { heading: 'PWM Source', className: 'abdeep-sidepanel-choice-row', specs: [spec('osc1PwmSource', { kind: 'segmented', label: '' })] },
        { heading: 'OSC Settings', className: 'abdeep-sidepanel-switch-row', specs: [spec('oscKeyReset', { activeLabel: 'Key Reset ON', inactiveLabel: 'Key Reset OFF' })] },
        {
          heading: 'OSC 1 Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('osc1PitchMod', { size: 'sm' }),
            spec('pulseWidth', { size: 'sm' }),
            spec('osc1AftertouchPmod', { size: 'sm' }),
            spec('osc1ModwheelPmod', { size: 'sm' }),
          ],
        },
      ];
    },
  };
}
