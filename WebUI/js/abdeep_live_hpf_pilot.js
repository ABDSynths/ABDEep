/**
 * ABDEep -- js/abdeep_live_hpf_pilot.js
 * Mounts live ABDEep synthesis modules (HPF, VCA, VCF) via shared UnitKit v2 SSOT
 * (`ABYSSMIND_BLOCK_ROWS`), with DM12 hardware fader, 2-state tune SVG button & live popup.
 * Strictly < 165 lines. Zero emojis. ESLint clean.
 */

import '@abdsynths/shared/styles/components/unit-kit.css';
import '@abdsynths/shared/styles/components/unit-kit-controls.css';
import '@abdsynths/shared/styles/components/unit-kit-tooltip.css';
import '../css/abdeep-unitkit-skin.css';
import { ABYSSMIND_BLOCK_ROWS } from '@abdsynths/shared/components/synth-engines';
import { UnitBindingScope, attachUnitKitTooltip, formatKitValue, mountKitBlock } from '@abdsynths/shared/components/unit-kit';
import { ABDEEP_UNIT_ID } from './abdeep_unitkit.js';
import { createAbdeepEngineBridge, mapAbyssMindKeyToApvts } from './abdeep_abyssmind_host.js';
import { FRONT_SECTION_PROFILES } from './abdeep_live_section_profiles.js';

const TUNE_CLOSED_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><line x1="2" y1="4" x2="14" y2="4"/><line x1="2" y1="8" x2="14" y2="8"/><line x1="2" y1="12" x2="14" y2="12"/><circle cx="6" cy="4" r="1.6" fill="var(--color-panel-bg,currentColor)"/><circle cx="10" cy="8" r="1.6" fill="var(--color-panel-bg,currentColor)"/><circle cx="6" cy="12" r="1.6" fill="var(--color-panel-bg,currentColor)"/></svg>';
const TUNE_OPEN_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><line x1="2" y1="4" x2="14" y2="4"/><line x1="2" y1="8" x2="14" y2="8"/><line x1="2" y1="12" x2="14" y2="12"/><circle cx="11" cy="4" r="2" fill="currentColor"/><circle cx="5" cy="8" r="2" fill="currentColor"/><circle cx="10" cy="12" r="2" fill="currentColor"/></svg>';

function findClonedBlock(sectionId, profile) {
  if (typeof profile.createBlock === 'function') { return profile.createBlock(); }
  for (const row of ABYSSMIND_BLOCK_ROWS) {
    const match = (row.sections || []).find((s) => s.id === sectionId);
    if (match) { return profile.adaptBlock(match); }
  }
  return null;
}

function formatSpecLiveValue(spec, rawVal) {
  if (!spec) { return String(rawVal ?? ''); }
  if (spec.activeLabel || spec.inactiveLabel) {
    return Number(rawVal) >= 0.5 ? (spec.activeLabel || 'ON') : (spec.inactiveLabel || 'OFF');
  }
  if (Array.isArray(spec.choices)) {
    const match = spec.choices.find((c) => (typeof c === 'object' ? Number(c.value) === Math.round(rawVal) : false));
    if (match) { return match.label; }
    const idx = Math.max(0, Math.min(spec.choices.length - 1, Math.round(rawVal)));
    return typeof spec.choices[idx] === 'object' ? spec.choices[idx].label : String(spec.choices[idx]);
  }
  return formatKitValue(spec, rawVal, 'en');
}

export function buildAbdeepTooltipResolver(specsList, engBridge, fallbackRegion) {
  const specs = new Map((specsList || []).map((s) => [s.key, s]));
  return (paramId) => {
    const spec = specs.get(paramId);
    const apvtsId = mapAbyssMindKeyToApvts(paramId);
    const metaMap = typeof window !== 'undefined' && typeof window.buildTooltipParamMeta === 'function'
      ? window.buildTooltipParamMeta() : null;
    const info = (apvtsId && metaMap?.[apvtsId]) || null;
    const liveValue = formatSpecLiveValue(spec, engBridge.getParam(paramId));
    if (!info) { return { title: spec?.label || paramId, value: liveValue, rows: [] }; }
    const typeLabel = info.type ? info.type.charAt(0).toUpperCase() + info.type.slice(1) : 'Value';
    return {
      title: String(info.name || spec?.label || paramId).replace(/_/g, ' '),
      value: liveValue,
      rows: [
        { key: 'NRPN', val: info.nrpn, tone: 'blue' },
        { key: 'SysEx Byte', val: `b[${info.byteOffset}]`, tone: 'green' },
        { key: 'Region', val: info.region || fallbackRegion },
        { key: 'Type', val: typeLabel },
      ],
      description: info.desc || '',
    };
  };
}

function attachEditIconButton(secEl, head, profile) {
  if (!head) { return null; }
  head.classList.add('module-header');
  if (!profile.editBtnId) { return null; }
  let btn = head.querySelector(`#${profile.editBtnId}`);
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.id = profile.editBtnId;
    btn.className = 'btn btn-xs btn-outline edit-panel-btn is-icon-btn';
    btn.dataset.accent = 'orange';
    btn.setAttribute('aria-label', profile.editTooltip);
    btn.setAttribute('data-ctrl-tooltip', profile.editTooltip);
    (head.querySelector('.abd-kit-card-actions') || head).appendChild(btn);
  }
  const paintIcon = () => {
    const open = secEl.classList.contains('module-editing-active');
    btn.innerHTML = open ? TUNE_OPEN_SVG : TUNE_CLOSED_SVG;
    btn.classList.toggle('is-active', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };
  paintIcon();
  if (typeof MutationObserver === 'function') {
    const obs = new MutationObserver(paintIcon);
    obs.observe(secEl, { attributes: true, attributeFilter: ['class'] });
    return obs;
  }
  return null;
}

export function mountAbdeepLiveSection(sectionId, sectionElOverride = null, options = {}) {
  if (typeof document === 'undefined') { return null; }
  const profile = FRONT_SECTION_PROFILES[sectionId];
  if (!profile) { return null; }
  const secEl = sectionElOverride || document.getElementById(profile.elId);
  const blockSpec = findClonedBlock(sectionId, profile);
  if (!secEl || !blockSpec) { return null; }

  const resolveRawBridge = () => options.bridge
    || (typeof window !== 'undefined' && typeof window.getBridge === 'function' ? window.getBridge() : null);
  const store = options.store || (typeof window !== 'undefined' ? window.parameterStore : null);
  const engBridge = createAbdeepEngineBridge(options.bridge || null, store);
  const scope = new UnitBindingScope();

  secEl.replaceChildren();
  secEl.classList.add('abdeep-unitkit-module');
  if (profile.layoutClass) { secEl.classList.add(profile.layoutClass); }

  let tooltip = null;
  const block = mountKitBlock(secEl, scope, engBridge, blockSpec, {
    unitId: ABDEEP_UNIT_ID, locale: 'en', expandMode: 'drawer', showFaderValue: false,
    onParamTouch: (label, valText, key) => {
      window.abdeepDisplayHost?.bus.showParam(profile.lcdTitle, label, valText, { origin: 'user' });
      tooltip?.updateLive(key, valText);
    },
  });

  profile.postMount?.(secEl);
  const allBasicSpecs = [
    ...(blockSpec.basic || []),
    ...((blockSpec.instances || []).flatMap((inst) => inst.basic || [])),
  ];
  tooltip = attachUnitKitTooltip(secEl, { resolveMeta: buildAbdeepTooltipResolver(allBasicSpecs, engBridge, profile.lcdTitle) });
  const editObserver = attachEditIconButton(secEl, block.card?.headEl, profile);

  let syncing = false;
  const syncFromBridge = () => {
    if (syncing) { return; }
    syncing = true;
    try { scope.sync(engBridge.getState(), engBridge); }
    finally { syncing = false; }
  };
  syncFromBridge();

  const watched = new Set(profile.watchApvts);
  const onBridgeParam = (paramId) => { if (watched.has(paramId)) { syncFromBridge(); } };
  let attachedBridge = null;
  let attachTimer = null;
  const ensureBridgeListener = () => {
    const b = resolveRawBridge();
    if (b && b !== attachedBridge && typeof b.onParameterChanged === 'function') {
      attachedBridge = b;
      b.onParameterChanged(onBridgeParam);
      syncFromBridge();
      return true;
    }
    return false;
  };
  if (!ensureBridgeListener() && typeof setInterval === 'function') {
    let tries = 0;
    attachTimer = setInterval(() => {
      tries += 1;
      if (ensureBridgeListener() || tries > 30) { clearInterval(attachTimer); attachTimer = null; }
    }, 50);
  }

  return {
    scope, block, tooltip, syncFromBridge,
    destroy() {
      editObserver?.disconnect();
      if (attachTimer) { clearInterval(attachTimer); attachTimer = null; }
      attachedBridge?.offParameterChanged?.(onBridgeParam);
      tooltip?.destroy(); block?.destroy?.(); scope.destroy();
      secEl.classList.remove('abdeep-unitkit-module');
      if (profile.layoutClass) { secEl.classList.remove(profile.layoutClass); }
    },
  };
}

export const initAbdeepHpfPilot = (el = null, opts = {}) => mountAbdeepLiveSection('hpf', el, opts);
export const initAbdeepVcaPilot = (el = null, opts = {}) => mountAbdeepLiveSection('vca', el, opts);
export const initAbdeepVcfPilot = (el = null, opts = {}) => mountAbdeepLiveSection('vcf', el, opts);
export const initAbdeepPolyPilot = (el = null, opts = {}) => mountAbdeepLiveSection('poly', el, opts);
export const initAbdeepArpPilot = (el = null, opts = {}) => mountAbdeepLiveSection('arp', el, opts);
export const initAbdeepLfoPilot = (el = null, opts = {}) => mountAbdeepLiveSection('lfo', el, opts);
export const initAbdeepOscPilot = (el = null, opts = {}) => mountAbdeepLiveSection('osc', el, opts);
export const initAbdeepEnvPilot = (el = null, opts = {}) => mountAbdeepLiveSection('env', el, opts);

if (typeof document !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  const boot = () => {
    initAbdeepHpfPilot(); initAbdeepVcaPilot(); initAbdeepVcfPilot();
    initAbdeepPolyPilot(); initAbdeepArpPilot(); initAbdeepLfoPilot();
    initAbdeepOscPilot(); initAbdeepEnvPilot();
  };
  if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', boot); }
  else { boot(); }
}
