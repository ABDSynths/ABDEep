/**
 * ABDEep -- js/abdeep_block_drawer.js
 * Cajon lateral canonico sobre createBlockDrawer (UnitKit v2).
 * Reutiliza perfiles de abdeep_live_sidepanel_profiles*.js como blockSpec
 * (zonas basic / expanded / shared). Capa opt-in: no sustituye
 * abdeep_live_sidepanel_bridge.js todavia.
 * Strictly < 120 lines.
 */

import { createBlockDrawer } from '@abdsynths/shared/components/unit-kit';
import { ABDEEP_UNIT_ID } from './abdeep_unitkit.js';
import { t, getLocale, setLocale } from './i18n/index.js';
import { SIDE_PANEL_PROFILES } from './abdeep_live_sidepanel_profiles.js';
import { buildLfoSidePanelProfile } from './abdeep_live_sidepanel_profiles_lfo.js';
import { buildOscSidePanelProfile } from './abdeep_live_sidepanel_profiles_osc.js';
import { buildEnvSidePanelProfile } from './abdeep_live_sidepanel_profiles_env.js';
import { createAbdeepEngineBridge } from './abdeep_abyssmind_host.js';

function resolveProfile(sectionId) {
  if (sectionId === 'lfo1' || sectionId === 'lfo') {
    return buildLfoSidePanelProfile(1);
  }
  if (sectionId === 'lfo2') {
    return buildLfoSidePanelProfile(2);
  }
  if (sectionId === 'osc1' || sectionId === 'osc') {
    return buildOscSidePanelProfile(1);
  }
  if (sectionId === 'osc2') {
    return buildOscSidePanelProfile(2);
  }
  if (sectionId === 'env1' || sectionId === 'env') {
    return buildEnvSidePanelProfile(1);
  }
  if (sectionId === 'env2') {
    return buildEnvSidePanelProfile(2);
  }
  if (sectionId === 'env3') {
    return buildEnvSidePanelProfile(3);
  }
  return SIDE_PANEL_PROFILES[sectionId] || null;
}

function profileToBlockSpec(profile) {
  if (!profile) {
    return null;
  }
  const groups = profile.getGroups?.() || [];
  const basic = [];
  const expanded = [];
  for (const grp of groups) {
    const target = grp.className?.includes('fader') ? expanded : basic;
    for (const spec of grp.specs) {
      target.push(spec);
    }
  }
  return {
    id: `abdeep-${profile.region?.toLowerCase() || 'panel'}`,
    title: profile.title,
    basic,
    expanded,
    sharedBasic: [],
    sharedExpanded: [],
  };
}

export function createAbdeepBlockDrawer({
  unitId = ABDEEP_UNIT_ID,
  side = 'left',
  bridge = null,
  getState = null,
  onClose = null,
} = {}) {
  const engBridge = bridge || createAbdeepEngineBridge();
  const drawer = createBlockDrawer({
    id: 'abdeep-block-drawer',
    unitId,
    side,
    bridge: engBridge,
    getLocale,
    t,
    getState: getState || (() => engBridge.getState?.() || {}),
    onClose,
  });

  const openSection = (sectionId, activeInstance = null) => {
    const profile = resolveProfile(sectionId);
    if (!profile) {
      return false;
    }
    drawer.openBlock(profileToBlockSpec(profile), null, activeInstance);
    return true;
  };

  return {
    openSection,
    openBlock: drawer.openBlock,
    sync: drawer.sync,
    refresh: drawer.refresh,
    setLocale: drawer.setLocale,
    close: drawer.close,
    isOpen: drawer.isOpen,
    getCurrentBlock: drawer.getCurrentBlock,
    getDrawer: drawer.getDrawer,
    destroy: drawer.destroy,
  };
}

if (typeof window !== 'undefined') {
  window.ABDDeepBlockDrawer = {
    ...(window.ABDDeepBlockDrawer || {}),
    createAbdeepBlockDrawer,
  };
}
