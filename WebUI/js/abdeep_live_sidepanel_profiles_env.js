/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_env.js
 * Declarative <side-panel> control groups for VCA / VCF / MOD Env Editors on UnitKit v2.
 * Strictly < 90 lines. Zero emojis. ESLint clean.
 */

const ENV_NAMES = { 1: 'VCA', 2: 'VCF', 3: 'MOD' };
const ENV_TRIGGER_CHOICES = [
  { value: 0, label: 'Key' },
  { value: 1, label: 'LFO 1' },
  { value: 2, label: 'LFO 2' },
  { value: 3, label: 'Loop' },
  { value: 4, label: 'Sequence' },
];

export function buildEnvSidePanelProfile(unitNum = 1) {
  const n = unitNum === 2 ? 2 : unitNum === 3 ? 3 : 1;
  const p = `env${n}`;
  const atkKey = n === 1 ? 'attack' : `${p}Attack`;
  const decKey = n === 1 ? 'decay' : `${p}Decay`;
  const susKey = n === 1 ? 'sustain' : `${p}Sustain`;
  const relKey = n === 1 ? 'release' : `${p}Release`;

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
          specs: [
            { key: `${p}AttackCurve`, role: 'continuous', label: 'Atk Curv', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
            { key: `${p}DecayCurve`, role: 'continuous', label: 'Dec Curv', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
            { key: `${p}SustainCurve`, role: 'continuous', label: 'Sus Curv', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
            { key: `${p}ReleaseCurve`, role: 'continuous', label: 'Rel Curv', min: 0, max: 1, defaultValue: 0.5, size: 'sm' },
          ],
        },
        {
          heading: 'Envelope Times / ADSR Faders',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { key: atkKey, role: 'continuous', label: 'Attack', unit: 's', min: 0, max: 10, defaultValue: 0.01, size: 'sm' },
            { key: decKey, role: 'continuous', label: 'Decay', unit: 's', min: 0, max: 10, defaultValue: 0.3, size: 'sm' },
            { key: susKey, role: 'continuous', label: 'Sustain', unit: '%', min: 0, max: 1, defaultValue: 0.8, size: 'sm' },
            { key: relKey, role: 'continuous', label: 'Release', unit: 's', min: 0, max: 10, defaultValue: 0.4, size: 'sm' },
          ],
        },
        {
          heading: 'Envelope Trigger Source',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{
            key: `${p}TriggerMode`, kind: 'segmented', role: 'choice',
            hideLabel: true, label: '', defaultValue: 0, choices: ENV_TRIGGER_CHOICES,
          }],
        },
      ];
    },
  };
}
