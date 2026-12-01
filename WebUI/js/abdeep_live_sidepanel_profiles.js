/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles.js
 * Declarative <side-panel> control groups (HPF, VCA, VCF) built on UnitKit v2 specs.
 * Strictly < 125 lines. Zero emojis. ESLint clean.
 */

import { ABYSSMIND_BLOCK_ROWS } from '@abdsynths/shared/components/synth-engines';
import { PERF_SIDE_PANEL_PROFILES } from './abdeep_live_sidepanel_profiles_perf.js';

function collectSectionMap(sectionId) {
  for (const row of ABYSSMIND_BLOCK_ROWS) {
    const match = (row.sections || []).find((s) => s.id === sectionId);
    if (match) {
      const all = [...(match.basic || []), ...(match.expanded || [])];
      return new Map(all.map((s) => [s.key, s]));
    }
  }
  return new Map();
}

export const SIDE_PANEL_PROFILES = {
  hpf: {
    title: 'HPF Editor',
    region: 'HPF',
    watchApvts: ['hpf_boost_enable', 'hpf_cutoff'],
    getGroups() {
      const m = collectSectionMap('hpf');
      return [
        {
          heading: 'HPF Bass Boost',
          className: 'abdeep-sidepanel-switch-row',
          specs: [{ ...m.get('hpfBassBoost'), activeLabel: 'BOOST ON', inactiveLabel: 'BOOST OFF' }],
        },
        {
          heading: 'HPF Cutoff Frequency',
          className: 'abdeep-sidepanel-fader-row',
          specs: [{ ...m.get('hpfCutoff'), label: 'Frequency', size: 'md' }],
        },
      ];
    },
  },
  vca: {
    title: 'VCA Editor',
    region: 'VCA',
    watchApvts: ['vca_mode', 'vca_level', 'vca_env_depth', 'vca_vel_sens', 'vca_pan_spread'],
    getGroups() {
      const m = collectSectionMap('vca');
      return [
        {
          heading: 'VCA Sound Mode',
          className: 'abdeep-sidepanel-switch-row',
          specs: [{ ...m.get('vcaMode'), role: 'boolean', activeLabel: 'BALLSY', inactiveLabel: 'TRANSPARENT', defaultValue: 0 }],
          postMount(row) { row.querySelector('.abd-hw-toggle-btn')?.classList.add('vca-mode-btn'); },
        },
        {
          heading: 'VCA Level & Modulation',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { ...m.get('level'), label: 'Level', size: 'md' },
            { ...m.get('vcaEnvDepth'), label: 'Env Depth', size: 'md' },
            { ...m.get('vcaVelSens'), label: 'Vel Sens', size: 'md' },
            { ...m.get('pan'), label: 'Pan Spread', size: 'md' },
          ],
        },
      ];
    },
  },
  vcf: {
    title: 'VCF Filter Editor',
    region: 'VCF',
    watchApvts: [
      'vcf_model', 'vcf_moog_submode', 'vcf_korg_submode', 'vcf_pole_mode', 'vcf_env_polarity',
      'vcf_lfo_select', 'vcf_cutoff', 'vcf_resonance', 'vcf_env_depth', 'vcf_env_vel',
      'vcf_lfo_depth', 'vcf_key_tracking', 'vcf_pitch_bend', 'vcf_aftertouch_lfo', 'vcf_modwheel_lfo',
    ],
    getGroups() {
      const m = collectSectionMap('vcf');
      return [
        {
          heading: 'VCF Model',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ ...m.get('vcfModel'), label: '', choices: ['DM12', 'Moog', 'Korg'] }],
        },
        {
          heading: 'Moog Filter Type',
          className: 'abdeep-sidepanel-choice-row',
          when: { vcfModel: 1 },
          specs: [{ ...m.get('vcfMoogSubMode'), label: '', choices: ['Lowpass', 'Bandpass', 'Highpass'] }],
        },
        {
          heading: 'Korg Filter Type',
          className: 'abdeep-sidepanel-choice-row',
          when: { vcfModel: 2 },
          specs: [{ ...m.get('vcfKorgSubMode'), label: '', choices: ['K35 Lowpass', 'K35 Highpass'] }],
        },
        {
          heading: 'LPF Type',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ ...m.get('vcfPoleMode'), label: '', choices: ['2-Pole', '4-Pole'] }],
        },
        {
          heading: 'Envelope Polarity / Phase',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{
            key: 'vcfEnvPolarity', role: 'choice', label: '', defaultValue: 1,
            choices: [{ value: 1, label: 'Normal' }, { value: 0, label: 'Inverted' }],
          }],
        },
        {
          heading: 'Filter LFO Modulation Source',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ ...m.get('vcfLfoSelect'), label: '', choices: ['LFO 1', 'LFO 2'] }],
        },
        {
          heading: 'VCF Faders & Modulators',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { ...m.get('cutoffHz'), label: 'Cutoff', size: 'sm' },
            { ...m.get('resonance'), label: 'Res', size: 'sm' },
            { key: 'vcfEnvDepth', role: 'continuous', label: 'Env Dep', min: 0, max: 1, defaultValue: 0.375, size: 'sm' },
            { ...m.get('vcfEnvVel'), label: 'Env Vel', size: 'sm' },
            { ...m.get('lfoDepth'), label: 'LFO Dep', size: 'sm' },
          ],
        },
        {
          heading: '',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { ...m.get('vcfKeyTrack'), label: 'Keyb', size: 'sm' },
            { ...m.get('vcfPitchBend'), label: 'P.Bend', size: 'sm' },
            { key: 'vcfAftertouchLfo', role: 'continuous', label: 'Aft-LFO', min: 0, max: 1, defaultValue: 0, size: 'sm' },
            { key: 'vcfModwheelLfo', role: 'continuous', label: 'MW-LFO', min: 0, max: 1, defaultValue: 0, size: 'sm' },
          ],
        },
      ];
    },
  },
  ...PERF_SIDE_PANEL_PROFILES,
};
