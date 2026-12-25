/**
 * ABDEep -- js/abdeep_live_sidepanel_profiles_lfo.js
 * Declarative <side-panel> control groups for LFO 1 & LFO 2 projecting ABDShared SSOT.
 * Strictly < 80 lines. Zero emojis. ESLint clean.
 */

import { resolveAbyssMindSpec as spec } from '@abdsynths/shared/components/synth-engines';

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
          specs: [spec(`${p}Shape`, { kind: 'segmented', role: 'choice', label: '' })],
        },
        {
          heading: 'Modulation, Rates & Phase',
          className: 'abdeep-sidepanel-fader-row',
          specs: [
            spec(rateKey, { label: 'Rate', size: 'sm' }),
            spec(`${p}Delay`, { size: 'sm' }),
            spec(`${p}Slew`, { size: 'sm' }),
            spec(`${p}Phase`, { size: 'sm' }),
          ],
        },
        {
          heading: 'Sync Options',
          className: 'abdeep-sidepanel-toggle-row',
          specs: [
            spec(`${p}KeySync`),
            spec(`${p}ArpSync`, { activeLabel: 'Arp Sync ON', inactiveLabel: 'Arp Sync OFF' }),
          ],
        },
        {
          heading: 'Extended Mode (LfoAnalog)',
          className: 'abdeep-sidepanel-switch-row',
          specs: [spec(extKey)],
        },
        {
          heading: 'Tempo & Sync Division',
          className: 'abdeep-sidepanel-toggle-row',
          when: { [extKey]: 1 },
          specs: [spec(`${p}TempoSync`), spec(`${p}SyncDiv`, { label: '' })],
        },
        {
          heading: 'KeySync Mode',
          className: 'abdeep-sidepanel-choice-row',
          when: { [extKey]: 1 },
          specs: [spec(`${p}KeySyncMode`, { kind: 'segmented', label: '' })],
        },
        {
          heading: 'Pulse & Polarity',
          className: 'abdeep-sidepanel-toggle-row',
          when: { [extKey]: 1 },
          specs: [spec(`${p}Pulse25`), spec(`${p}Polarity`)],
        },
        {
          heading: 'LFO Depth',
          className: 'abdeep-sidepanel-fader-row',
          when: { [extKey]: 1 },
          specs: [spec(`${p}Depth`, { label: 'Depth', size: 'sm' })],
        },
      ];
    },
  };
}
