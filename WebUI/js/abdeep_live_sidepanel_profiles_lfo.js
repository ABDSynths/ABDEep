/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_lfo.js
 * Declarative <side-panel> control groups for LFO 1 & LFO 2 Editors on UnitKit v2.
 * Strictly < 110 lines. Zero emojis. ESLint clean.
 */

const LFO_SHAPES = ['Sine', 'Triangle', 'Square', 'Ramp Up', 'Ramp Dn', 'S&H', 'Glide'];
const LFO_SYNC_DIVS = [
  '32/1', '16/1', '8/1', '4/1', '2/1', '1/1', '1/2', '1/4', '1/8', '1/16',
  '1/32', '1/64', '1/2T', '1/4T', '1/8T', '1/16T', '1/2D', '1/4D', '1/8D', '1/16D',
];

export function buildLfoSidePanelProfile(unitNum = 1) {
  const n = unitNum === 2 ? 2 : 1;
  const p = `lfo${n}`;
  const rateKey = n === 1 ? 'lfoRate' : 'lfo2Rate';
  const extKey = `${p}ExtMode`;

  return {
    title: `LFO ${n} Editor`,
    region: `LFO ${n}`,
    watchApvts: [
      `${p}_shape`, `${p}_rate`, `${p}_delay`, `${p}_slew`, `${p}_mono_mode`,
      `${p}_key_sync`, `${p}_arp_sync`, `${p}_ext_mode`, `${p}_tempo_sync`,
      `${p}_sync_div`, `${p}_keysync_mode`, `${p}_pulse25`, `${p}_polarity`, `${p}_depth`,
    ],
    getGroups() {
      return [
        {
          heading: 'LFO Waveform Shape',
          className: 'abdeep-sidepanel-choice-row',
          specs: [{ key: `${p}Shape`, kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: LFO_SHAPES }],
        },
        {
          heading: 'Modulation, Rates & Phase',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            { key: rateKey, role: 'continuous', label: 'Rate', unit: 'Hz', min: 0.05, max: 20, log: true, defaultValue: n === 1 ? 2 : 1.2, size: 'sm' },
            { key: `${p}Delay`, role: 'continuous', label: 'Delay', min: 0, max: 1, defaultValue: 0, size: 'sm' },
            { key: `${p}Slew`, role: 'continuous', label: 'Slew', min: 0, max: 1, defaultValue: 0, size: 'sm' },
            { key: `${p}Phase`, role: 'continuous', label: 'Phase', min: 0, max: 1, defaultValue: 0, size: 'sm' },
          ],
        },
        {
          heading: 'Sync Options',
          className: 'abdeep-sidepanel-toggle-row',
          specs: [
            { key: `${p}KeySync`, role: 'boolean', label: 'Key Sync', activeLabel: 'Key Sync ON', inactiveLabel: 'Key Sync OFF', defaultValue: 0 },
            { key: `${p}ArpSync`, role: 'boolean', label: 'Arp Sync', activeLabel: 'Arp Sync ON', inactiveLabel: 'Arp Sync OFF', defaultValue: 0 },
          ],
        },
        {
          heading: 'Extended Mode (LfoAnalog)',
          className: 'abdeep-sidepanel-switch-row',
          specs: [{ key: extKey, role: 'boolean', label: 'Extended Mode', activeLabel: 'Extended Mode ON', inactiveLabel: 'Extended Mode OFF', defaultValue: 0 }],
        },
        {
          heading: 'Tempo & Sync Division',
          className: 'abdeep-sidepanel-toggle-row',
          when: { [extKey]: 1 },
          specs: [
            { key: `${p}TempoSync`, role: 'boolean', label: 'BPM Sync', activeLabel: 'BPM Sync ON', inactiveLabel: 'BPM Sync OFF', defaultValue: 0 },
            { key: `${p}SyncDiv`, role: 'select', label: '', defaultValue: 7, choices: LFO_SYNC_DIVS },
          ],
        },
        {
          heading: 'KeySync Mode',
          className: 'abdeep-sidepanel-choice-row',
          when: { [extKey]: 1 },
          specs: [{ key: `${p}KeySyncMode`, kind: 'segmented', role: 'choice', label: '', defaultValue: 0, choices: ['Voice', 'Beat', 'Free'] }],
        },
        {
          heading: 'Pulse & Polarity',
          className: 'abdeep-sidepanel-toggle-row',
          when: { [extKey]: 1 },
          specs: [
            { key: `${p}Pulse25`, role: 'boolean', label: 'Pulse 25%', activeLabel: 'Pulse 25% ON', inactiveLabel: 'Pulse 25% OFF', defaultValue: 0 },
            { key: `${p}Polarity`, role: 'boolean', label: 'Unipolar', activeLabel: 'Unipolar ON', inactiveLabel: 'Unipolar OFF', defaultValue: 0 },
          ],
        },
        {
          heading: 'LFO Depth',
          className: 'abdeep-sidepanel-fader-row',
          when: { [extKey]: 1 },
          specs: [{ key: `${p}Depth`, role: 'continuous', label: 'Depth', min: 0, max: 1, defaultValue: 1, size: 'sm' }],
        },
      ];
    },
  };
}
