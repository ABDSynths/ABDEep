// WebUI/js/calibration_lab_tab_roundtrip.js — Events binder for CalibrationLabPage Round-Trip tab.
// A/B helpers live in calibration_lab_tab_roundtrip_ab.js and renderers in _render.js / _ab_render.js.
/* global runABCompareReport, addKnownException, removeKnownException */

CalibrationLabPage.prototype.bindRoundTripEvents = function () {
  const loadA = this.querySelector('#rt-load-a');
  const loadB = this.querySelector('#rt-load-b');
  const runBtn = this.querySelector('#rt-run');
  const hideExactCb = this.querySelector('#rt-hide-exact');
  const sourceInfo = this.querySelector('#rt-source-info');
  const modeSingle = this.querySelector('#rt-mode-single');
  const modeAb = this.querySelector('#rt-mode-ab');

  const currentMode = () => (this._roundTripMode === 'ab' ? 'ab' : 'single');

  if (modeSingle) {
    modeSingle.onclick = () => {
      this._roundTripMode = 'single';
      this.render();
    };
  }
  if (modeAb) {
    modeAb.onclick = () => {
      this._roundTripMode = 'ab';
      this.render();
    };
  }

  const loadFromPatch = (side) => {
    const store = window.calibrationStore;
    if (!store) {return;}
    const state = store.getState();
    const patch = side === 'A' ? state.selectedPatchA : state.selectedPatchB;
    if (!patch || !patch.unpackedBytes || patch.unpackedBytes.length < 242) {
      if (sourceInfo) {sourceInfo.textContent = `Patch ${side} has no valid unpackedBytes`;}
      return;
    }

    if (currentMode() === 'ab') {
      if (side === 'A') {
        this._rtPatchA = patch;
      } else {
        this._rtPatchB = patch;
      }
      this._abReport = null;
      if (sourceInfo) {sourceInfo.textContent = `A: ${this._rtPatchA?.name || 'unnamed'} · B: ${this._rtPatchB?.name || 'not loaded'}`;}
    } else {
      this._roundTripBytes = patch.unpackedBytes.slice(0, 242);
      if (sourceInfo) {sourceInfo.textContent = `Loaded ${patch.name || 'unnamed'} (${side}) — ${this._roundTripBytes.length} bytes`;}
      this._roundTripReport = null;
    }
    this.render();
  };

  if (loadA) {loadA.onclick = () => loadFromPatch('A');}
  if (loadB) {loadB.onclick = () => loadFromPatch('B');}

  const rerunAbCompare = () => {
    const store = window.calibrationStore;
    const state = store ? store.getState() : { selectedPatchA: null, selectedPatchB: null };
    const patchA = this._rtPatchA || state.selectedPatchA;
    const patchB = this._rtPatchB || state.selectedPatchB;
    const report = runABCompareReport(patchA, patchB);
    if (report && report.error && sourceInfo) {sourceInfo.textContent = report.error;}
    this._abReport = report;
    this.render();
  };

  const exAdd = this.querySelector('#rt-ex-add');
  const exRemove = this.querySelector('#rt-ex-remove');
  const exReason = this.querySelector('#rt-ex-reason');
  if (exAdd) {
    exAdd.onclick = () => {
      const store = window.calibrationStore;
      const state = store ? store.getState() : {};
      const patchB = this._rtPatchB || state.selectedPatchB;
      if (!patchB || !patchB.bankName || !Number.isFinite(patchB.patchIndex)) { return; }
      addKnownException(patchB.bankName, patchB.patchIndex, exReason ? exReason.value : '');
      rerunAbCompare();
    };
  }
  if (exRemove) {
    exRemove.onclick = () => {
      const store = window.calibrationStore;
      const state = store ? store.getState() : {};
      const patchB = this._rtPatchB || state.selectedPatchB;
      if (!patchB || !patchB.bankName || !Number.isFinite(patchB.patchIndex)) { return; }
      removeKnownException(patchB.bankName, patchB.patchIndex);
      rerunAbCompare();
    };
  }

  if (runBtn) {
    runBtn.onclick = async () => {
      if (currentMode() === 'ab') {
        rerunAbCompare();
        return;
      }

      if (!this._roundTripBytes || this._roundTripBytes.length < 242) {
        if (sourceInfo) {sourceInfo.textContent = 'Load a patch first';}
        return;
      }
      const bridge = getBridge();
      let report;
      if (bridge && typeof bridge.runRoundTripValidator === 'function') {
        const raw = await bridge.runRoundTripValidator(JSON.stringify(this._roundTripBytes));
        if (raw) { report = raw; }
      }
      if (!report) {
        report = runRoundTripValidation(this._roundTripBytes);
      }
      this._roundTripReport = report;
      this.render();
    };
  }

  if (hideExactCb) {
    hideExactCb.onchange = () => {
      this._roundTripHideExact = !!hideExactCb.checked;
      this.render();
    };
  }
};
