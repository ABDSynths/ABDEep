/**
 * @purpose FX preset application: applies a saved preset to the bridge and updates UI.
 * @classification Module/Effects/Presets/Apply
 */

window.applyFxPreset = function (presetData, slotNumber) {
  slotNumber = slotNumber || window._selectedFxSlot || 1;
  const bridge = getBridge();
  if (!bridge) { return; }

  const resolveId = (typeof window.getFxPresetEffectId === 'function')
    ? window.getFxPresetEffectId
    : (p) => (p.type <= 1.0 ? Math.round(p.type * 49.0) : Math.round(p.type));
  const typeVal = resolveId(presetData);

  bridge.setParameter('fx' + slotNumber + '_type', typeVal / 49.0);

  for (let i = 0; i < 12 && i < presetData.params.length; i++) {
    bridge.setParameter('fx' + slotNumber + '_param' + (i + 1), presetData.params[i]);
  }

  if (presetData.gain !== undefined) {
    bridge.setParameter('fx' + slotNumber + '_gain', presetData.gain);
  }

  const selectEl = document.querySelector('.fx-type-select[data-slot="' + slotNumber + '"]');
  if (selectEl) {
    selectEl.value = typeVal;
    const displayEl = document.getElementById('fx' + slotNumber + '-type-mini-display');
    if (displayEl) {
      displayEl.innerText = (window.FX_TYPE_NAMES && window.FX_TYPE_NAMES[typeVal]) || 'Bypass';
    }
  }

  const isBypassed = (typeVal === 0);
  const artCard = document.getElementById('fx' + slotNumber + '-art-card');
  const artLed = document.getElementById('fx' + slotNumber + '-art-led');
  const artStatus = document.getElementById('fx' + slotNumber + '-art-status');
  const artImg = document.getElementById('fx' + slotNumber + '-art-img');
  if (artImg && typeof window.getFxModelArtwork === 'function') {
    artImg.src = window.getFxModelArtwork(typeVal);
  }
  if (artCard) { artCard.classList.toggle('is-bypassed', isBypassed); }
  if (artLed) { artLed.classList.toggle('is-active', !isBypassed); }
  if (artStatus) { artStatus.textContent = isBypassed ? 'BYP' : 'ON'; }
  const faceplateBtn = document.querySelector('.fx-edit-faceplate-btn[data-slot="' + slotNumber + '"]');
  if (faceplateBtn) {
    faceplateBtn.disabled = isBypassed;
    faceplateBtn.classList.toggle('is-disabled', isBypassed);
    if (isBypassed) {
      faceplateBtn.setAttribute('disabled', 'disabled');
      faceplateBtn.setAttribute('title', 'Efecto en Bypass (sin faceplate)');
    } else {
      faceplateBtn.removeAttribute('disabled');
      faceplateBtn.removeAttribute('title');
    }
  }
  if (isBypassed && window._faceplateModalInstance && typeof window._faceplateModalInstance.isOpen === 'function' && window._faceplateModalInstance.isOpen()) {
    if (window._faceplateModalInstance.activeSlotIdx === slotNumber - 1) {
      window._faceplateModalInstance.close();
    }
  }

  if (window.deepmindState) {
    window.deepmindState['fx' + slotNumber + '.effect'] = typeVal;
    if (presetData.gain !== undefined) {
      window.deepmindState['fx' + slotNumber + '.gain'] = presetData.gain;
    }
  }

  if (typeof window._setGainSliderPos === 'function') {
    const offsetMap = { 1: 218, 2: 219, 3: 220, 4: 221 };
    window._setGainSliderPos('fx' + slotNumber + '_gain', offsetMap[slotNumber] || 221);
  }

  if (slotNumber === window._selectedFxSlot) {
    if (typeof window.renderActiveEffectParams === 'function') {
      window.renderActiveEffectParams();
    }
  }

  if (window._faceplateModalInstance && typeof window._faceplateModalInstance.isOpen === 'function' && window._faceplateModalInstance.isOpen()) {
    if (window._faceplateModalInstance.activeSlotIdx === slotNumber - 1) {
      const modalSel = document.getElementById('fx-modal-presets');
      if (modalSel && typeof window._loadAllFxPresets === 'function') {
        const allPresets = window._loadAllFxPresets();
        const pIdx = allPresets.findIndex(p => p.name === presetData.name);
        if (pIdx >= 0) { modalSel.value = String(pIdx); }
      }
      if (window._faceplateModalInstance.activeInstance?.syncFromBridge) {
        window._faceplateModalInstance.activeInstance.syncFromBridge();
      }
    }
  }

  if (typeof window.lcdSafeUpdate === 'function') {
    const lcd = document.getElementById('lcd-screen-main');
    // Fase 3 §4.1: presetData.name viene de localStorage (dato externo) → escapar antes del sink
    const safeName = (typeof globalThis.escapeHtml === 'function') ? globalThis.escapeHtml(presetData.name) : presetData.name;
    if (lcd) {
      window.lcdSafeUpdate(lcd, 'FX Preset Loaded: ' + safeName + ' \u2192 FX' + slotNumber, null, { useQueue: false });
    }
  }
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { applyFxPreset: window.applyFxPreset };
}
