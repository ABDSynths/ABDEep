/**
 * @purpose Simple property setters mixed into CalibrationStore api.
 * Extracted from calibration_store.js.
 */

(function () {
  'use strict';

  const VALID_TABS = ['raw', 'semantic', 'engine', 'effective', 'audio-ab', 'patchdiff', 'roundtrip', 'live'];
  const VALID_FILTER_KEYS = ['showOnlyDifferences', 'showOnlyCritical', 'showOnlyAliases', 'search'];

  function attachCalStoreSetters(api, getState, setState) {
    api.setActiveTab = function (tab) {
      if (VALID_TABS.indexOf(tab) === -1) { return; }
      setState({ activeTab: tab });
    };

    api.setSelectedVoiceIndex = function (index) {
      const safeIndex = Math.max(0, Math.min(11, Number(index) || 0));
      setState({ selectedVoiceIndex: safeIndex });
    };

    api.setSelectedPatchA = function (patch) {
      setState({ selectedPatchA: patch || null });
    };

    api.setSelectedPatchB = function (patch) {
      setState({ selectedPatchB: patch || null });
    };

    api.setFilters = function (partialFilters) {
      const cleaned = {};
      for (let ki = 0; ki < VALID_FILTER_KEYS.length; ki++) {
        const key = VALID_FILTER_KEYS[ki];
        if (partialFilters && key in partialFilters) { cleaned[key] = partialFilters[key]; }
      }
      setState({ filters: { ...getState().filters, ...cleaned } });
    };

    api.setSelectedRow = function (key) {
      setState({ selectedRowKey: key || null });
    };

    api.swapPatches = function () {
      const s = getState();
      setState({ selectedPatchA: s.selectedPatchB, selectedPatchB: s.selectedPatchA });
    };

    api.setCalibrationSpec = function (spec) {
      setState({ calibrationSpec: (typeof spec === 'object' && spec !== null) ? spec : null });
    };

    api.setLiveScanActive = function (active) {
      const wasActive = getState().liveScanActive;
      if (active && !wasActive) {
        setState({ liveScanActive: true });
        api.startLiveScan();
      } else if (!active && wasActive) {
        api.stopLiveScan();
        setState({ liveScanActive: false, liveScanTimerId: null });
      }
    };

    api.setComplianceReport = function (report) {
      setState({ complianceReport: report });
    };
  }

  if (typeof window !== 'undefined') {
    window._attachCalStoreSetters = attachCalStoreSetters;
  }
  globalThis._attachCalStoreSetters = attachCalStoreSetters;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { _attachCalStoreSetters: attachCalStoreSetters };
  }
})();
