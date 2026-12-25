/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_env.js
 * Declarative <side-panel> control groups for VCA / VCF / MOD Env Editors projecting ABDShared SSOT.
 * Strictly < 70 lines. Zero emojis. ESLint clean.
 */

import { resolveAbyssMindSpec as spec } from '@abdsynths/shared/components/synth-engines';

const ENV_NAMES = { 1: 'VCA', 2: 'VCF', 3: 'MOD' };
const ENV_ADSR_NAMES = ['Attack', 'Decay', 'Sustain', 'Release'];

export function buildEnvSidePanelProfile(unitNum = 1) {
  const n = unitNum === 2 ? 2 : unitNum === 3 ? 3 : 1;
  const p = `env${n}`;
  const adsrKeys = n === 1
    ? ['attack', 'decay', 'sustain', 'release']
    : [`${p}Attack`, `${p}Decay`, `${p}Sustain`, `${p}Release`];

  return {
    title: `${ENV_NAMES[n]} Env Editor`,
    region: 'ENV',
    watchApvts: [
      `${p}_attack`, `${p}_decay`, `${p}_sustain`, `${p}_release`,
      `${p}_attack_curve`, `${p}_decay_curve`, `${p}_sustain_curve`, `${p}_release_curve`,
      `${p}_trigger_mode`,
    ],
    getGroups() {
      return [
        {
          heading: 'Envelope Curves (ADSR)',
          className: 'abdeep-sidepanel-fader-row',
          specs: ['AttackCurve', 'DecayCurve', 'SustainCurve', 'ReleaseCurve'].map((k) => spec(`${p}${k}`, { size: 'sm' })),
        },
        {
          heading: 'Envelope Times / ADSR Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: adsrKeys.map((k, idx) => spec(k, { label: ENV_ADSR_NAMES[idx], size: 'sm' })),
        },
        {
          heading: 'Envelope Trigger Source',
          className: 'abdeep-sidepanel-choice-row',
          specs: [spec(`${p}TriggerMode`, { kind: 'segmented', role: 'choice', hideLabel: true, label: '' })],
        },
      ];
    },
  };
}
