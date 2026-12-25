/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_perf.js
 * Declarative <side-panel> control groups for POLY, ARP & PORTA projecting ABDShared SSOT.
 * Strictly < 115 lines. Zero emojis. ESLint clean.
 */

import { resolveAbyssMindSpec as spec } from '@abdsynths/shared/components/synth-engines';

export const PERF_SIDE_PANEL_PROFILES = {
  poly: {
    title: 'Polyphony & Unison',
    region: 'POLY',
    watchApvts: ['voice_mode', 'note_priority', 'trigger_mode', 'unison_detune', 'voice_drift', 'param_drift', 'drift_rate'],
    getGroups() {
      return [
        { heading: 'Polyphony / Voice Mode', className: 'abdeep-sidepanel-choice-row', specs: [spec('voiceMode', { kind: 'segmented', role: 'choice', label: '' })] },
        { heading: 'Note Priority', className: 'abdeep-sidepanel-choice-row', specs: [spec('notePriority', { label: '' })] },
        { heading: 'Envelope Trigger Mode', className: 'abdeep-sidepanel-choice-row', specs: [spec('triggerMode', { role: 'choice', label: '' })] },
        {
          heading: 'Unison & Drift Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('unisonDetune', { label: 'Detune', size: 'sm' }),
            spec('voiceDrift', { label: 'Drift', size: 'sm' }),
            spec('paramDrift', { label: 'Par Drft', size: 'sm' }),
            spec('driftRate', { label: 'Drft Rate', size: 'sm' }),
          ],
        },
      ];
    },
  },
  arp: {
    title: 'Arpeggiator Settings',
    region: 'ARP',
    watchApvts: [
      'arp_enable', 'arp_hold', 'arp_key_sync', 'arp_clock_divider', 'arp_velocity_gate',
      'arp_mode', 'arp_pattern', 'arp_octave', 'arp_swing', 'arp_rate', 'arp_gate_time',
    ],
    getGroups() {
      return [
        {
          heading: 'Arpeggiator Status',
          className: 'abdeep-sidepanel-toggle-row',
          specs: [spec('arpEnable'), spec('arpHold'), spec('arpKeySync')],
        },
        { heading: 'Clock Rate / Divider', className: 'abdeep-sidepanel-choice-row', specs: [spec('arpClockDivider', { label: '' })] },
        { heading: 'Velocity Gate', className: 'abdeep-sidepanel-choice-row', specs: [spec('arpVelocityGate', { label: '' })] },
        { heading: 'Arpeggiator Mode', className: 'abdeep-sidepanel-choice-row', specs: [spec('arpMode', { label: '' })] },
        { heading: 'Arp Pattern', className: 'abdeep-sidepanel-choice-row', specs: [spec('arpPattern', { label: '' })] },
        { heading: 'Octave Range', className: 'abdeep-sidepanel-choice-row', specs: [spec('arpOctave', { label: '' })] },
        {
          heading: 'Arpeggiator Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('arpSwing', { size: 'sm' }),
            spec('arpRate', { size: 'sm' }),
            spec('arpGateTime', { label: 'Gate Time', size: 'sm' }),
          ],
        },
      ];
    },
  },
  porta: {
    title: 'Glide & Voice Settings',
    region: 'PORTA',
    watchApvts: [
      'porta_mode', 'note_priority', 'trigger_mode', 'global_portamento',
      'global_tune', 'transpose', 'porta_osc_bal', 'pitch_bend_up', 'pitch_bend_down',
    ],
    getGroups() {
      return [
        { heading: 'Portamento Mode', className: 'abdeep-sidepanel-choice-row', specs: [spec('portaMode', { kind: 'segmented', role: 'choice', label: '' })] },
        { heading: 'Note Priority', className: 'abdeep-sidepanel-choice-row', specs: [spec('notePriority', { label: '' })] },
        { heading: 'Trigger Mode', className: 'abdeep-sidepanel-choice-row', specs: [spec('triggerMode', { role: 'choice', label: '' })] },
        {
          heading: 'Portamento / Tune Sliders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('portaTime', { label: 'Porta Time', size: 'sm' }),
            spec('globalTune', { size: 'sm' }),
            spec('transpose', { size: 'sm' }),
            spec('portaOscBal', { label: 'Osc Bal', size: 'sm' }),
          ],
        },
        {
          heading: 'Pitch Bend Range',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('pitchBendUp', { label: 'Bend Up', size: 'sm' }),
            spec('pitchBendDown', { label: 'Bend Down', size: 'sm' }),
          ],
        },
      ];
    },
  },
};
