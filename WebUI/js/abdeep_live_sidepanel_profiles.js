/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles.js
 * Declarative <side-panel> control groups (HPF, VCA, VCF) projecting ABDShared SSOT.
 * Strictly < 125 lines. Zero emojis. ESLint clean.
 */

import { resolveAbyssMindSpec as spec } from '@abdsynths/shared/components/synth-engines';
import { PERF_SIDE_PANEL_PROFILES } from './abdeep_live_sidepanel_profiles_perf.js';

export const SIDE_PANEL_PROFILES = {
  hpf: {
    title: 'HPF Editor',
    region: 'HPF',
    watchApvts: ['hpf_boost_enable', 'hpf_cutoff'],
    getGroups() {
      return [
        {
          heading: 'HPF Bass Boost',
          className: 'abdeep-sidepanel-switch-row',
          specs: [spec('hpfBassBoost', { activeLabel: 'BOOST ON', inactiveLabel: 'BOOST OFF' })],
        },
        {
          heading: 'HPF Cutoff Frequency',
          className: 'abdeep-sidepanel-fader-row',
          specs: [spec('hpfCutoff', { label: 'Frequency', size: 'md' })],
        },
      ];
    },
  },
  vca: {
    title: 'VCA Editor',
    region: 'VCA',
    watchApvts: ['vca_mode', 'vca_level', 'vca_env_depth', 'vca_vel_sens', 'vca_pan_spread'],
    getGroups() {
      return [
        {
          heading: 'VCA Sound Mode',
          className: 'abdeep-sidepanel-switch-row',
          specs: [spec('vcaMode', { role: 'boolean', activeLabel: 'BALLSY', inactiveLabel: 'TRANSPARENT', defaultValue: 0 })],
          postMount(row) { row.querySelector('.abd-hw-toggle-btn')?.classList.add('vca-mode-btn'); },
        },
        {
          heading: 'VCA Level & Modulation',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('level', { label: 'Level', size: 'md' }),
            spec('vcaEnvDepth', { label: 'Env Depth', size: 'md' }),
            spec('vcaVelSens', { label: 'Vel Sens', size: 'md' }),
            spec('pan', { label: 'Pan Spread', size: 'md' }),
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
      return [
        { heading: 'VCF Model', className: 'abdeep-sidepanel-choice-row', specs: [spec('vcfModel', { label: '' })] },
        { heading: 'Moog Filter Type', className: 'abdeep-sidepanel-choice-row', when: { vcfModel: 1 }, specs: [spec('vcfMoogSubMode', { label: '' })] },
        { heading: 'Korg Filter Type', className: 'abdeep-sidepanel-choice-row', when: { vcfModel: 2 }, specs: [spec('vcfKorgSubMode', { label: '' })] },
        { heading: 'LPF Type', className: 'abdeep-sidepanel-choice-row', specs: [spec('vcfPoleMode', { label: '' })] },
        { heading: 'Envelope Polarity / Phase', className: 'abdeep-sidepanel-choice-row', specs: [spec('vcfEnvPolarity', { label: '' })] },
        { heading: 'Filter LFO Modulation Source', className: 'abdeep-sidepanel-choice-row', specs: [spec('vcfLfoSelect', { label: '' })] },
        {
          heading: 'VCF Faders & Modulators',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('cutoffHz', { label: 'Cutoff', size: 'sm' }),
            spec('resonance', { label: 'Res', size: 'sm' }),
            spec('vcfEnvDepth', { label: 'Env Dep', size: 'sm' }),
            spec('vcfEnvVel', { label: 'Env Vel', size: 'sm' }),
            spec('lfoDepth', { label: 'LFO Dep', size: 'sm' }),
          ],
        },
        {
          heading: '',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec('vcfKeyTrack', { label: 'Keyb', size: 'sm' }),
            spec('vcfPitchBend', { label: 'P.Bend', size: 'sm' }),
            spec('vcfAftertouchLfo', { size: 'sm' }),
            spec('vcfModwheelLfo', { size: 'sm' }),
          ],
        },
      ];
    },
  },
  ...PERF_SIDE_PANEL_PROFILES,
};
