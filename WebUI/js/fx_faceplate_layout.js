/**
 * ABD Eep — fx_faceplate_layout.js
 * Utilidades de lectura de ranura FX, apertura de modal y diagramas de enrutamiento.
 * Extraído de fx_faceplate_modal.js (B9c).
 *
 * Las dependencias de @abdsynths/shared se resuelven en runtime a través de
 * window.FxFaceplateModal / window.DeepMindFxSlotBridge, asignadas por la
 * fachada fx_faceplate_modal.js tras la evaluación de los módulos ES.
 */

import { attachCoverPopup, buildFxCoverPopupData, hideCoverHoverPopover } from '@abdsynths/shared/components';
import { FxTopologyDiagram, findAlgorithmByFxId } from '@abdsynths/shared/components';

/**
 * Lee el typeId del efecto para una ranura dada desde el DOM o el puente nativo.
 * @param {number} slot - número de ranura (1..4)
 * @returns {number} typeId del efecto (0 si bypass/no válido)
 */
export function readSlotFxTypeId(slot) {
  const sel = document.querySelector(`.fx-type-select[data-slot="${slot}"]`);
  if (sel && sel.value !== '') {
    return parseInt(sel.value, 10);
  }
  if (typeof window._readFxParamValue === 'function') {
    const offsetType = slot === 1 ? 166 : (slot === 2 ? 179 : (slot === 3 ? 192 : 205));
    return Math.round(window._readFxParamValue(`fx${slot}_type`, offsetType, 0.0) * 49.0);
  }
  return 0;
}

/**
 * Abre la modal de faceplate FX para una ranura.
 * @param {number} slotIdx - índice de ranura (1-based)
 * @returns {boolean} true si se abrió la modal, false si está en bypass
 */
export function openFxFaceplateModal(slotIdx) {
  hideCoverHoverPopover();
  const slot = Number(slotIdx) || 1;
  const typeId = readSlotFxTypeId(slot);

  if (!typeId || typeId <= 0 || isNaN(typeId)) {
    return false;
  }

  const effectName = (window.FX_TYPE_NAMES && window.FX_TYPE_NAMES[typeId]) || 'Effect';
  const foundAlgo = typeof findAlgorithmByFxId === 'function' ? findAlgorithmByFxId(typeId) : null;
  const algoId = window.DEEPMIND_TO_ALGO[typeId] || foundAlgo?.id || 'generic';

  if (!window._faceplateModalInstance) {
    const FxFaceplateModal = window.FxFaceplateModal;
    if (FxFaceplateModal) {
      window._faceplateModalInstance = new FxFaceplateModal({ getSampleRate: () => 48000 });
    } else {
      return false;
    }
  }
  if (typeof window !== 'undefined') {
    window._faceplateModalInstance = window._faceplateModalInstance;
  }

  const DeepMindFxSlotBridge = window.DeepMindFxSlotBridge;
  if (!DeepMindFxSlotBridge) {return false;}

  const slotBridge = new DeepMindFxSlotBridge(slot, algoId, effectName, typeId);
  window._faceplateModalInstance.open(slot - 1, algoId, '', slotBridge);
  return true;
}

/**
 * Actualiza el diagrama de enrutamiento FX (topología + actividad de ranuras).
 * @param {number|undefined} topo - topología activa (opcional)
 */
export function updateFxRoutingDiagram(topo) {
  const container = document.getElementById('fx-routing-diagram-container');
  if (!container) {return;}

  const act = [1, 2, 3, 4].map((slot) => {
    const sel = document.querySelector(`.fx-type-select[data-slot="${slot}"]`);
    if (sel) {
      return parseInt(sel.value, 10) !== 0;
    }
    if (typeof window._readFxParamValue === 'function') {
      const offsetType = slot === 1 ? 166 : (slot === 2 ? 179 : (slot === 3 ? 192 : 205));
      const val = window._readFxParamValue(`fx${slot}_type`, offsetType, 0.0);
      return Math.round(val * 49.0) !== 0;
    }
    return true;
  });

  const routingSelect = document.getElementById('fx-routing-select');
  const activeTopo = topo !== undefined ? Number(topo) : (routingSelect ? parseInt(routingSelect.value, 10) : 0);

  if (!window._fxTopologyDiagramInstance || window._fxTopologyDiagramInstance.container !== container) {
    window._fxTopologyDiagramInstance = new FxTopologyDiagram(container, {
      topology: activeTopo,
      slotActivity: act,
      labels: ['1', '2', '3', '4'],
      showLimiter: true,
      showCardHeader: true,
    });
  } else {
    window._fxTopologyDiagramInstance.setSlotActivity(act);
    window._fxTopologyDiagramInstance.setTopology(activeTopo);
  }
}

/**
 * Vincula los popovers de portada de arte FX para las 4 ranuras.
 */
export function bindAbdeepFxArtCoverPopups() {
  for (let slot = 1; slot <= 4; slot++) {
    const card = document.getElementById(`fx${slot}-art-card`);
    if (!card) {continue;}
    const target = card.querySelector('.fx-slot-thumb-frame') || card;
    attachCoverPopup(target, () => {
      const typeId = readSlotFxTypeId(slot);
      if (!typeId || typeId <= 0 || isNaN(typeId)) {
        return null;
      }
      const foundAlgo = typeof findAlgorithmByFxId === 'function' ? findAlgorithmByFxId(typeId) : null;
      const algoId = window.DEEPMIND_TO_ALGO[typeId] || foundAlgo?.id || 'generic';
      const effectName = (window.FX_TYPE_NAMES && window.FX_TYPE_NAMES[typeId]) || foundAlgo?.name || 'Effect';
      const artwork = typeof window.getFxModelArtwork === 'function' ? window.getFxModelArtwork(typeId) : (foundAlgo?.image || '');
      return buildFxCoverPopupData(
        { ...(foundAlgo || {}), id: algoId, fxId: typeId, name: effectName, image: artwork },
        { extraPills: [`FX${slot}`] }
      );
    }, { click: false });
  }
}
