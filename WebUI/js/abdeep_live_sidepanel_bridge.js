/**
 * ABDEep -- js/abdeep_live_sidepanel_bridge.js
 * Migrates <side-panel> extended controls for HPF, VCA & VCF to canonical UnitKit v2
 * (`HardwareFader`, `HardwareButtonToggle`, `Segmented`, `attachUnitKitTooltip`),
 * preserving interactive canvas graphics, reactive subpanels & collapse bar.
 * Strictly < 135 lines. Zero emojis. ESLint clean.
 */

import {
  UnitBindingScope,
  attachUnitKitTooltip,
  evaluateWhen,
  mountKitSpecCell,
  resolveUnitContext,
} from '@abdsynths/shared/components/unit-kit';
import { ABDEEP_UNIT_ID } from './abdeep_unitkit.js';
import { createAbdeepEngineBridge } from './abdeep_abyssmind_host.js';
import { buildAbdeepTooltipResolver } from './abdeep_live_hpf_pilot.js';
import { SIDE_PANEL_PROFILES } from './abdeep_live_sidepanel_profiles.js';
import { buildLfoSidePanelProfile } from './abdeep_live_sidepanel_profiles_lfo.js';
import { buildOscSidePanelProfile } from './abdeep_live_sidepanel_profiles_osc.js';
import { buildEnvSidePanelProfile } from './abdeep_live_sidepanel_profiles_env.js';

let activeSession = null;

function resolveSidePanelProfile(sectionId) {
  if (sectionId === 'lfo1' || sectionId === 'lfo') { return buildLfoSidePanelProfile(1); }
  if (sectionId === 'lfo2') { return buildLfoSidePanelProfile(2); }
  if (sectionId === 'osc1' || sectionId === 'osc') { return buildOscSidePanelProfile(1); }
  if (sectionId === 'osc2') { return buildOscSidePanelProfile(2); }
  if (sectionId === 'env1' || sectionId === 'env') { return buildEnvSidePanelProfile(1); }
  if (sectionId === 'env2') { return buildEnvSidePanelProfile(2); }
  if (sectionId === 'env3') { return buildEnvSidePanelProfile(3); }
  return SIDE_PANEL_PROFILES[sectionId] || null;
}

export function bindUnitKitSidePanel(sectionId, container, titleEl, options = {}) {
  activeSession?.destroy();
  activeSession = null;

  const profile = resolveSidePanelProfile(sectionId);
  if (!profile || !container) { return null; }
  if (titleEl) { titleEl.innerText = profile.title; }

  const rawBridge = options.bridge
    || (typeof window !== 'undefined' && typeof window.getBridge === 'function' ? window.getBridge() : null);
  const store = options.store || (typeof window !== 'undefined' ? window.parameterStore : null);
  const engBridge = createAbdeepEngineBridge(rawBridge, store);
  const ctx = resolveUnitContext(ABDEEP_UNIT_ID, { showFaderValue: false });
  const scope = new UnitBindingScope();

  container.replaceChildren();
  container.classList.add('abdeep-sidepanel-unitkit', 'abdeep-unitkit-module');

  const allSpecs = [];
  const conditionalWrappers = [];
  let tooltip = null;

  const evalConditions = () => {
    const st = engBridge.getState();
    for (const item of conditionalWrappers) {
      item.wrapEl.hidden = !evaluateWhen(item.when, st);
    }
  };

  for (const grp of profile.getGroups()) {
    const wrapEl = document.createElement('div');
    wrapEl.className = 'abdeep-sidepanel-group';
    if (grp.heading) {
      const heading = document.createElement('div');
      heading.className = 'panel-section-title';
      heading.textContent = grp.heading;
      wrapEl.appendChild(heading);
    }
    const rowEl = document.createElement('div');
    rowEl.className = grp.className;
    wrapEl.appendChild(rowEl);
    container.appendChild(wrapEl);

    if (grp.when) { conditionalWrappers.push({ wrapEl, when: grp.when }); }

    for (const spec of grp.specs) {
      allSpecs.push(spec);
      mountKitSpecCell(rowEl, scope, engBridge, spec, {
        unitId: ABDEEP_UNIT_ID,
        context: ctx,
        locale: 'en',
        showFaderValue: false,
        onParamInput: () => { evalConditions(); },
        onParamTouch: (label, valText, key) => {
          window.abdeepDisplayHost?.bus.showParam(profile.region, label, valText, { origin: 'user' });
          tooltip?.updateLive(key, valText);
          if (typeof window.drawPanelGraphic === 'function') { window.drawPanelGraphic(); }
        },
      });
    }
    grp.postMount?.(rowEl);
  }

  tooltip = attachUnitKitTooltip(container, {
    resolveMeta: buildAbdeepTooltipResolver(allSpecs, engBridge, profile.region),
  });

  let syncing = false;
  const syncFromBridge = () => {
    if (syncing) { return; }
    syncing = true;
    try {
      scope.sync(engBridge.getState(), engBridge);
      evalConditions();
    } finally { syncing = false; }
  };
  syncFromBridge();

  const watched = new Set(profile.watchApvts);
  const onBridgeParam = (paramId) => {
    if (watched.has(paramId)) {
      syncFromBridge();
      if (typeof window.drawPanelGraphic === 'function') { window.drawPanelGraphic(); }
    }
  };
  rawBridge?.onParameterChanged?.(onBridgeParam);

  activeSession = {
    scope, tooltip, syncFromBridge,
    destroy() {
      rawBridge?.offParameterChanged?.(onBridgeParam);
      tooltip?.destroy();
      scope.destroy();
      container.classList.remove('abdeep-sidepanel-unitkit', 'abdeep-unitkit-module');
    },
  };
  return activeSession;
}

if (typeof window !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  window.bindPanelHpfControls = (c, _s, t) => bindUnitKitSidePanel('hpf', c, t);
  window.bindPanelVcaControls = (c, _s, t) => bindUnitKitSidePanel('vca', c, t);
  window.bindPanelVcfControls = (c, _s, t) => bindUnitKitSidePanel('vcf', c, t);
  window.bindPanelPolyControls = (c, _s, t) => bindUnitKitSidePanel('poly', c, t);
  window.bindPanelArpControls = (c, _s, t) => bindUnitKitSidePanel('arp', c, t);
  window.bindPanelPortaControls = (c, _s, t) => bindUnitKitSidePanel('porta', c, t);
  window.bindPanelLfoControls = (c, s, t) => bindUnitKitSidePanel(s?.panelActiveLfo === 2 ? 'lfo2' : 'lfo1', c, t);
  window.bindPanelOscControls = (c, s, t) => bindUnitKitSidePanel(s?.panelActiveOsc === 2 ? 'osc2' : 'osc1', c, t);
  window.bindPanelEnvControls = (c, s, t) => bindUnitKitSidePanel(`env${s?.panelActiveEnv || 1}`, c, t);
}
