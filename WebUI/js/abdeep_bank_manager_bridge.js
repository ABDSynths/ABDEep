/**
 * ABDEep -- js/abdeep_bank_manager_bridge.js
 * Universal ABDBankManager host bridge for DeepMind 12 + AbyssMind Pro (`patch.params`).
 * Strictly < 180 lines. ESLint clean. Zero emojis.
 */

import '@abdsynths/shared/styles/components/modal-dialog.css';
import '@abdsynths/shared/components/BankManager/unifiedBank.css';
import { openUniversalBankManager } from '@abdsynths/shared/components';
import { openWorkspaceBackupModal } from '@abdsynths/shared/components/BankManager/index.js';
import { createWorkspaceStorageDriver } from '@abdsynths/shared/utils/BanksStorage/index.js';
import './abdeep_shared_midi.js';
import { createAbdeepWorkspaceCallbacks } from './abdeep_workspace_adapter.js';
import {
  createWorkspaceBackup,
  inspectBackupRestorePlan,
  applyWorkspaceBackup,
} from '@abdsynths/bank-manager-workspace';
import {
  TOTAL_SLOTS,
  applyExtendedProParams,
  base64ToBytes,
  bytesToBase64,
  decodeHostPatchPayload,
  encodeHostPatchPayload,
  normalize242,
  readSlotPatch,
  resolveGlobalSlot,
} from './abdeep_bank_manager_codec.js';

const HOST_MODEL_ID = 'abd-abyssmind-pro';

export function createAbdeepBankManagerBridge(env = typeof window !== 'undefined' ? window : {}) {
  const listeners = new Map();
  let midiInputRef = null;
  let midiInputPrevHandler = null;
  const emit = (ev, payload) => { listeners.get(ev)?.forEach((cb) => cb(payload)); };
  const detachMidi = () => {
    if (midiInputRef && midiInputPrevHandler !== undefined) { midiInputRef.onmidimessage = midiInputPrevHandler; }
    midiInputRef = null;
    midiInputPrevHandler = null;
  };
  const writeSlot = (slot, data) => {
    const dec = decodeHostPatchPayload(data?.payload, data?.system, data?.name || `Patch ${Number(slot) + 1}`);
    const patch = {
      index: resolveGlobalSlot(slot).patchIndex,
      name: dec.name,
      unpackedBytes: dec.unpackedBytes,
      params: dec.params,
      meta: { ...(typeof env?.createDefaultMeta === 'function' ? env.createDefaultMeta() : {}), ...dec.meta },
    };
    if (!data?.audition) {
      const { bankLetter, patchIndex } = resolveGlobalSlot(slot);
      if (Array.isArray(env?.hardwareBanks?.[bankLetter])) { env.hardwareBanks[bankLetter][patchIndex] = patch; }
      const active = env?.currentActiveBank;
      if (active && !String(active).startsWith('Factory Bank') && Array.isArray(env?.loadedBanks?.[active])) {
        env.loadedBanks[active][patchIndex] = patch;
      }
    }
    return patch;
  };
  const handlers = {
    requestState() {
      emit('hostModel', { modelId: HOST_MODEL_ID });
      emit('hostInfo', { modelId: HOST_MODEL_ID, hardwareModelId: 'behringer-deepmind12', name: 'ABDEep / AbyssMind Pro', systems: ['native', 'sysex'], bankCapacity: TOTAL_SLOTS });
    },
    'preset.read'(data = {}) {
      const slot = Number(data.slot) || 0;
      const patch = readSlotPatch(env, slot);
      if (!patch) { emit('preset.error', { requestId: data.requestId, message: `Empty DeepMind slot ${slot}` }); return; }
      emit('preset.data', { requestId: data.requestId, slot, name: patch.name || `Patch ${slot + 1}`, payload: encodeHostPatchPayload(patch, data.system) });
    },
    'bank.read'(data = {}) {
      const slots = [];
      for (let slot = 0; slot < TOTAL_SLOTS; slot++) {
        const patch = readSlotPatch(env, slot);
        if (patch) { slots.push({ slot, name: patch.name || `Patch ${slot + 1}`, payload: encodeHostPatchPayload(patch, data.system) }); }
      }
      emit('bank.data', { requestId: data.requestId, slots });
    },
    'preset.write'(data = {}) {
      const slot = Number(data.slot) || 0;
      const patch = writeSlot(slot, data);
      env?.triggerMidiDump?.(patch);
      applyExtendedProParams(env, patch.params);
      if (!data.audition) { env?._saveUserBanksToStorage?.(); }
      emit('preset.written', { requestId: data.requestId, slot, name: patch.name });
    },
    'bank.write'(data = {}) {
      const list = Array.isArray(data.slots) ? data.slots : [];
      for (const entry of list) { writeSlot(Number(entry?.slot) || 0, { ...entry, system: data.system }); }
      env?._saveUserBanksToStorage?.();
      emit('bank.written', { requestId: data.requestId, count: list.length });
    },
    'preset.capture'(data = {}) {
      const b = typeof env?.getBridge === 'function' ? env.getBridge() : null;
      const bytes = normalize242(env?._liveUnpackedBytes || env?._lastUnpackedBytes);
      env?.updateUnpackedBytesFromCache?.(bytes);
      const name = String(env?.currentActivePatchName || env?._lastPresetName || 'Captured Patch');
      const liveParams = b?.parameterCache ? { ...b.parameterCache } : {};
      const slot = data.slot !== undefined ? Number(data.slot) : Math.max(0, Number(env?.currentActivePatchIndex) || 0);
      emit('preset.captured', { requestId: data.requestId, slot, name, payload: encodeHostPatchPayload({ name, unpackedBytes: bytes, params: liveParams }, data.system, liveParams) });
    },
    'hardware.listPorts'() {
      const b = typeof env?.getBridge === 'function' ? env.getBridge() : null;
      emit('hardware.ports', {
        inputs: b?.midiInput ? [{ id: b.midiInput.id || 'dm12-in', name: b.midiInput.name || 'DeepMind 12 In' }] : [],
        outputs: b?.midiOutput ? [{ id: b.midiOutput.id || 'dm12-out', name: b.midiOutput.name || 'DeepMind 12 Out' }] : [],
      });
    },
    'hardware.listen'() {
      detachMidi();
      const b = typeof env?.getBridge === 'function' ? env.getBridge() : null;
      if (!b?.midiInput) { emit('hardware.listen.ack', { listening: false, device: null }); emit('hardware.error', 'No DeepMind 12 MIDI input connected'); return; }
      const prev = b.midiInput.onmidimessage || null;
      midiInputRef = b.midiInput;
      midiInputPrevHandler = prev;
      b.midiInput.onmidimessage = (ev) => {
        if (typeof prev === 'function') { prev(ev); }
        const bytes = ev?.data instanceof Uint8Array ? ev.data : new Uint8Array(ev?.data || []);
        if (bytes.length > 0 && bytes[0] === 0xF0) { emit('hardware.receive', { payload: bytesToBase64(bytes) }); }
      };
      emit('hardware.listen.ack', { listening: true, device: b.midiInput.name || 'DeepMind 12' });
    },
    'hardware.send'(data = {}) {
      const b = typeof env?.getBridge === 'function' ? env.getBridge() : null;
      if (!b?.midiOutput || typeof b.midiOutput.send !== 'function') { emit('hardware.error', 'No DeepMind 12 MIDI output connected'); return; }
      const bytes = base64ToBytes(data.payload);
      b.midiOutput.send(bytes);
      emit('hardware.sent', bytes.length);
    },
  };
  handlers.requestHostInfo = handlers.requestState;
  return {
    on(ev, cb) { if (!listeners.has(ev)) { listeners.set(ev, new Set()); } listeners.get(ev).add(cb); return () => listeners.get(ev)?.delete(cb); },
    send(action, data = {}) { handlers[action]?.(data); },
    destroy() { detachMidi(); listeners.clear(); },
  };
}

let activeModalHandle = null;

export function openAbdeepBankManager(options = {}) {
  if (activeModalHandle) { try { activeModalHandle.close?.(); } catch { /* ignore */ } activeModalHandle = null; }
  const env = options.env || (typeof window !== 'undefined' ? window : {});
  const driver = options.driver || createWorkspaceStorageDriver({ dirHandle: env?.__abdeepDirHandle || undefined });
  const hostBridge = createAbdeepBankManagerBridge(env);
  const patches = [];
  for (let slot = 0; slot < TOTAL_SLOTS; slot++) {
    const p = readSlotPatch(env, slot);
    if (p) { patches.push({ name: p.name || `Patch ${slot + 1}`, categoryId: 0, index: slot }); }
  }
  const activeLetter = String(env?.currentActiveBank || 'Factory Bank A').slice(-1).toUpperCase();
  let modal = null;
  const ws = createAbdeepWorkspaceCallbacks({ env, hostBridge, driver, getModal: () => modal });
  const safeLetter = ws.meta.bankLabels.includes(activeLetter) ? activeLetter : ws.meta.bankLabels[0];
  const selectedBankRel = `__builtin__/${ws.meta.modelId}-bank-${safeLetter.toLowerCase()}`;
  const selectedIndex = Math.max(0, Number(env?.currentActivePatchIndex) || 0);
  modal = openUniversalBankManager({
    hostModel: HOST_MODEL_ID,
    modelId: ws.meta.modelId,
    title: `ABDEep — ${ws.meta.displayName} / AbyssMind Pro Bank Manager`,
    zeroIframe: true,
    lockModel: true,
    capabilities: [],
    models: [{ id: ws.meta.modelId, name: ws.meta.displayName }],
    slotCapacity: ws.meta.bankCapacity,
    initialTargetId: safeLetter,
    selectedBankRel,
    selectedIndex,
    patches,
    locale: options.locale || 'en',
    ...ws,
    onLoadBank: async (bank) => { await ws.onLoadBank(bank); options.onLoadBank?.(bank); },
    onClose: () => { hostBridge.destroy(); if (activeModalHandle === modal) { activeModalHandle = null; } options.onClose?.(); },
    onOpenBackup: () => openWorkspaceBackupModal({
      banks: [],
      scopeModels: ws.scopeModels,
      models: ws.modelCatalog,
      locale: options.locale || 'en',
      onCreateBackup: ({ selectedModels }) => createWorkspaceBackup({ driver, scopeModels: ws.scopeModels, selectedModels }),
      onInspectBackupPlan: (backupBytes) => inspectBackupRestorePlan({ driver, backupBytes, scopeModels: ws.scopeModels }),
      onApplyBackup: ({ backupBytes, selectedRelPaths, conflictStrategy }) => applyWorkspaceBackup({ driver, backupBytes, selectedRelPaths, conflictStrategy, scopeModels: ws.scopeModels }),
      onRestored: async () => { await ws.refresh(); },
    }),
  });
  activeModalHandle = modal;
  ws.refresh();
  return modal;
}

if (typeof window !== 'undefined') {
  window.createAbdeepBankManagerBridge = createAbdeepBankManagerBridge;
  window.openAbdeepBankManager = openAbdeepBankManager;
}
