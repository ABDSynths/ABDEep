/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_perf.js
 * Declarative <side-panel> control groups for POLY & ARP editors on UnitKit v2.
 * Strictly < 115 lines. Zero emojis. ESLint clean.
 */

import { ABYSSMIND_BLOCK_ROWS } from '@abdsynths/shared/components/synth-engines';

const VOICE_MODES = [
  'Poly', 'Unison 2', 'Unison 3', 'Unison 4', 'Unison 6', 'Unison 12',
  'Mono', 'Mono 2', 'Mono 3', 'Mono 4', 'Mono 6', 'Poly 6', 'Poly 8',
];
const ARP_DIVISIONS = ['1/2', '3/8', '1/3', '1/4', '3/16', '1/6', '1/8', '3/32', '1/12', '1/16', '1/24', '1/32', '1/48'];
const ARP_MODES = ['UP', 'DOWN', 'UP-DOWN', 'UP-INV', 'DOWN-INV', 'UP-DN-INV', 'UP-ALT', 'DOWN-ALT', 'RANDOM', 'AS-PLAYED'];
const ARP_PATTERNS = [
  'None',
  ...Array.from({ length: 32 }, (_, i) => `Preset ${i + 1}`),
  ...Array.from({ length: 32 }, (_, i) => `User ${i + 1}`),
];

function collectPolyMap(instId = 'poly') {
  for (const row of ABYSSMIND_BLOCK_ROWS) {
    const poly = (row.sections || []).find((s) => s.id === 'poly');
    if (poly) {
      const inst = (poly.instances || []).find((i) => i.id === instId);
      return new Map([...(inst?.basic || []), ...(inst?.expanded || [])].map((s) => [s.key, s]));
    }
  }
  return new Map();
}

export const PERF_SIDE_PANEL_PROFILES = {
  poly: {
    title: 'Polyphony & Unison',
    region: 'POLY',
    watchApvts: ['voice_mode', 'note_priority', 'trigger_mode', 'unison_detune', 'voice_drift', 'param_drift', 'drift_rate'],
    getGroups() {
      const m = collectPolyMap();
      return [
        {
          heading: 'Polyphony / Voice Mode',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'voiceMode', kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: VOICE_MODES }],
        },
        {
          heading: 'Note Priority',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'notePriority', role: 'choice', label: '', defaultValue: 0, choices: ['Lowest', 'Highest', 'Last'] }],
        },
        {
          heading: 'Envelope Trigger Mode',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ ...m.get('triggerMode'), role: 'choice', label: '', choices: ['Mono', 'Retrig', 'Legato', 'One-Shot'] }],
        },
        {
          heading: 'Unison & Drift Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { key: 'unisonDetune', role: 'continuous', label: 'Detune', min: 0, max: 1, defaultValue: 0, size: 'sm' },
            { ...m.get('voiceDrift'), label: 'Drift', size: 'sm' },
            { ...m.get('paramDrift'), label: 'Par Drft', size: 'sm' },
            { ...m.get('driftRate'), label: 'Drft Rate', size: 'sm' },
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
          specs: [
            { key: 'arpEnable', role: 'boolean', label: 'Arp On', activeLabel: 'Arp On', inactiveLabel: 'Arp On', defaultValue: 0 },
            { key: 'arpHold', role: 'boolean', label: 'Hold', activeLabel: 'Hold', inactiveLabel: 'Hold', defaultValue: 0 },
            { key: 'arpKeySync', role: 'boolean', label: 'Key Sync', activeLabel: 'Key Sync', inactiveLabel: 'Key Sync', defaultValue: 0 },
          ],
        },
        {
          heading: 'Clock Rate / Divider',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'arpClockDivider', role: 'select', label: '', defaultValue: 6, choices: ARP_DIVISIONS }],
        },
        {
          heading: 'Velocity Gate',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'arpVelocityGate', role: 'choice', label: '', defaultValue: 0, choices: ['Gate', 'Velocity', 'Seq'] }],
        },
        {
          heading: 'Arpeggiator Mode',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'arpMode', role: 'select', label: '', defaultValue: 0, choices: ARP_MODES }],
        },
        {
          heading: 'Arp Pattern',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'arpPattern', role: 'select', label: '', defaultValue: 0, choices: ARP_PATTERNS }],
        },
        {
          heading: 'Octave Range',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'arpOctave', role: 'choice', label: '', defaultValue: 0, choices: ['1', '2', '3', '4'] }],
        },
        {
          heading: 'Arpeggiator Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { key: 'arpSwing', role: 'continuous', label: 'Swing', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
            { key: 'arpRate', role: 'continuous', label: 'Rate', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
            { key: 'arpGateTime', role: 'continuous', label: 'Gate Time', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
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
      const m = collectPolyMap('porta');
      const mPoly = collectPolyMap('poly');
      return [
        {
          heading: 'Portamento Mode',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ ...m.get('portaMode'), kind: 'segmented', role: 'choice', label: '' }],
        },
        {
          heading: 'Note Priority',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: 'notePriority', role: 'choice', label: '', defaultValue: 0, choices: ['Lowest', 'Highest', 'Last'] }],
        },
        {
          heading: 'Trigger Mode',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ ...mPoly.get('triggerMode'), role: 'choice', label: '', choices: ['Mono', 'Retrig', 'Legato', 'One-Shot'] }],
        },
        {
          heading: 'Portamento / Tune Sliders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { ...m.get('portaTime'), label: 'Porta Time', size: 'sm' },
            { key: 'globalTune', role: 'continuous', label: 'Tune', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
            { key: 'transpose', role: 'continuous', label: 'Transp', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
            { ...m.get('portaOscBal'), label: 'Osc Bal', size: 'sm' },
          ],
        },
        {
          heading: 'Pitch Bend Range',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { ...m.get('pitchBendUp'), label: 'Bend Up', size: 'sm' },
            { ...m.get('pitchBendDown'), label: 'Bend Down', size: 'sm' },
          ],
        },
      ];
    },
  },
};
