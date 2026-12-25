/**
 * ABDEep -- js/abdeep_live_section_profiles.js
 * Declarative front-panel section profiles adapting @abdsynths/shared ABYSSMIND_BLOCK_ROWS
 * to live ABDEep modules (HPF, VCA, VCF, POLY, ARP, LFO, OSC) without inline drawers.
 * Strictly < 165 lines. Zero emojis. ESLint clean.
 */

import { resolveAbyssMindSpec } from '@abdsynths/shared/components/synth-engines';
import { SYNTH_SECTION_PROFILES } from './abdeep_live_section_profiles_synth.js';

export const FRONT_SECTION_PROFILES = {
  hpf: {
    elId: 'hpf-section',
    editBtnId: 'hpf-edit-btn',
    editTooltip: 'Open HPF detail editor',
    lcdTitle: 'HPF',
    watchApvts: ['hpf_cutoff', 'hpf_boost_enable'],
    adaptBlock(block) {
      const specs = (block.basic || block.params || []).map((p) => {
        if (p.key === 'hpfBassBoost') { return { ...p, activeLabel: 'BOOST ON', inactiveLabel: 'BOOST OFF' }; }
        if (p.key === 'hpfCutoff') { return { ...p, label: 'Freq', size: 'md' }; }
        return { ...p };
      });
      return { ...block, basic: specs, expanded: [], sharedExpanded: [] };
    },
  },
  vca: {
    elId: 'vca-section',
    editBtnId: 'vca-edit-btn',
    editTooltip: 'Open VCA detail editor',
    lcdTitle: 'VCA',
    watchApvts: ['vca_level', 'vca_mode'],
    adaptBlock(block) {
      const specs = [];
      for (const p of (block.basic || block.params || [])) {
        if (p.key === 'vcaMode') {
          specs.push({ ...p, role: 'boolean', activeLabel: 'BALLSY', inactiveLabel: 'TRANSPARENT', defaultValue: 0 });
        } else if (p.key === 'level') {
          specs.push({ ...p, label: 'Level', size: 'md' });
        }
      }
      return { ...block, title: 'VCA', basic: specs, expanded: [], sharedExpanded: [] };
    },
    postMount(el) {
      const btn = el.querySelector('[data-param-id="vcaMode"] .abd-hw-toggle-btn');
      if (btn) { btn.classList.add('vca-mode-btn'); }
    },
  },
  vcf: {
    elId: 'vcf-section',
    editBtnId: 'vcf-edit-btn',
    editTooltip: 'Open VCF filter detail editor',
    lcdTitle: 'VCF',
    layoutClass: 'is-fader-row',
    watchApvts: ['vcf_cutoff', 'vcf_resonance', 'vcf_env_depth', 'vcf_lfo_depth', 'vcf_key_tracking'],
    adaptBlock(block) {
      const map = new Map((block.basic || block.params || []).map((p) => [p.key, p]));
      const specs = [
        { ...map.get('cutoffHz'), label: 'Freq', size: 'md' },
        { ...map.get('resonance'), label: 'Res', size: 'md' },
        resolveAbyssMindSpec('vcfEnvDepth', { size: 'md' }),
        { ...map.get('lfoDepth'), label: 'LFO', size: 'md' },
        { ...map.get('vcfKeyTrack'), label: 'KYBD', size: 'md' },
      ];
      return { ...block, title: 'VCF', basic: specs, expanded: [], sharedExpanded: [] };
    },
  },
  poly: {
    elId: 'poly-section',
    editBtnId: 'poly-edit-btn',
    editTooltip: 'Open Polyphony / Unison detail editor',
    lcdTitle: 'POLY',
    layoutClass: 'is-fader-row',
    watchApvts: ['unison_detune'],
    adaptBlock(block) {
      const polyInst = (block.instances || []).find((i) => i.id === 'poly');
      const detune = (polyInst?.basic || []).find((p) => p.key === 'unisonDetune');
      return {
        ...block,
        id: 'poly',
        title: 'Poly',
        instances: [],
        basic: [{ ...detune, label: 'Detune', size: 'md' }],
        expanded: [],
        sharedExpanded: [],
      };
    },
  },
  arp: {
    elId: 'arp-section',
    editBtnId: null,
    lcdTitle: 'ARP / SEQ',
    layoutClass: 'is-fader-row',
    watchApvts: ['arp_rate', 'arp_gate_time'],
    createBlock() {
      return {
        id: 'arp',
        title: 'Arp / Seq',
        basic: [
          resolveAbyssMindSpec('arpRate', { size: 'md' }),
          resolveAbyssMindSpec('arpGateTime', { size: 'md' }),
        ],
        expanded: [],
        sharedExpanded: [],
      };
    },
  },
  lfo: {
    elId: 'lfo-section',
    editBtnId: 'lfo-edit-btn',
    editTooltip: 'Open LFO detail editor',
    lcdTitle: 'LFO',
    layoutClass: 'is-inst-fader-row',
    watchApvts: ['lfo1_rate', 'lfo1_delay', 'lfo2_rate', 'lfo2_delay'],
    adaptBlock(block) {
      const i1 = (block.instances || []).find((i) => i.id === 'lfo1');
      const i2 = (block.instances || []).find((i) => i.id === 'lfo2');
      const m1 = new Map([...(i1?.basic || []), ...(i1?.expanded || [])].map((p) => [p.key, p]));
      const m2 = new Map([...(i2?.basic || []), ...(i2?.expanded || [])].map((p) => [p.key, p]));
      return {
        ...block,
        id: 'lfo',
        title: 'LFO 1 & 2',
        instances: [
          {
            id: 'lfo1', label: 'LFO 1', fullTitle: 'LFO 1', expanded: [],
            basic: [
              { ...m1.get('lfoRate'), label: 'LFO1 Rate', size: 'md' },
              { ...m1.get('lfo1Delay'), size: 'md' },
            ],
          },
          {
            id: 'lfo2', label: 'LFO 2', fullTitle: 'LFO 2', expanded: [],
            basic: [
              { ...m2.get('lfo2Rate'), label: 'LFO2 Rate', size: 'md' },
              { ...m2.get('lfo2Delay'), size: 'md' },
            ],
          },
        ],
        expanded: [],
        sharedExpanded: [],
      };
    },
    postMount(el) {
      el.querySelectorAll('.abd-kit-inst-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const unitNum = btn.dataset.instanceId === 'lfo2' ? 2 : 1;
          if (typeof window !== 'undefined') {
            window.panelEditState = window.panelEditState || {};
            window.panelEditState.panelActiveLfo = unitNum;
            if (window.panelEditState.currentPanelMode === 'LFO') {
              window.syncDetailPanelControls?.();
              window.drawPanelGraphic?.();
            }
          }
        });
      });
    },
  },
  ...SYNTH_SECTION_PROFILES,
};
