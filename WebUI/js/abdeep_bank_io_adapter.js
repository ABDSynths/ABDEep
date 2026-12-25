/**
 * ABDEep -- js/abdeep_bank_io_adapter.js
 * Operaciones de hardware (sin dialogs nativos), exportacion y CRUD usuario para ABDEep.
 */

import { createModalDialog } from '@abdsynths/shared/components/WebFrame/ModalDialog.js';
import behringerDm12Contract from '@abdsynths/shared/bank-manager-contracts/Models/behringer-dm12.ts';
import { buildClassifiedFolder, bytesToBase64 } from '@abdsynths/bank-manager-workspace';
import { normalize242, readSlotPatch } from './abdeep_bank_manager_codec.js';
import { buildAbdbankZipBytes, serializePatchEntry } from './abdeep_bank_edit_ops.js';

function triggerBrowserDownload(blob, fileName) {
  if (typeof document === 'undefined') { return; }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => { URL.revokeObjectURL(url); }, 5000);
}

function safeSlug(name, fallback = 'bank') {
  return String(name || fallback).replace(/[^a-zA-Z0-9_-]/g, '_');
}

function openHwConfirmDialog({ title, message, confirmLabel, cancelLabel }) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (val) => { if (!settled) { settled = true; resolve(val); } };
    const dlg = createModalDialog({
      id: `abd-hw-confirm-${Date.now()}`,
      badge: 'HW',
      title,
      size: 'sm',
      mode: 'modal',
      closedby: 'any',
      closeLabel: cancelLabel,
      onClose: () => { dlg.destroy(); finish(false); },
    });
    const wrap = document.createElement('div');
    wrap.className = 'abd-ubm-field';
    const p = document.createElement('p');
    p.textContent = message;
    const acts = document.createElement('div');
    acts.className = 'abd-ubm-pane-acts';
    acts.style.justifyContent = 'flex-end';
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button'; cancelBtn.className = 'abd-ubm-btn'; cancelBtn.textContent = cancelLabel;
    cancelBtn.onclick = () => { dlg.close(); finish(false); };
    const okBtn = document.createElement('button');
    okBtn.type = 'button'; okBtn.className = 'abd-ubm-btn is-primary'; okBtn.textContent = confirmLabel;
    okBtn.onclick = () => { dlg.close(); finish(true); };
    acts.append(cancelBtn, okBtn);
    wrap.append(p, acts);
    dlg.body.appendChild(wrap);
    dlg.open();
  });
}

export function getHardwareStatus(env, meta) {
  const b = typeof env?.getBridge === 'function' ? env.getBridge() : null;
  const syncConn = env?.hardwareSyncStore?.getConnectionState?.() === 'connected';
  const connected = Boolean(b?.midiOutput || syncConn);
  return {
    connected,
    deviceName: b?.midiOutput?.name || (connected ? meta.displayName : ''),
  };
}

export async function sendBankToHardware({ env, meta, presets, target, setStatus }) {
  const bridge = typeof env?.getBridge === 'function' ? env.getBridge() : null;
  if (!bridge?.midiOutput || typeof bridge.midiOutput.send !== 'function') {
    setStatus('Hardware MIDI output unavailable');
    return false;
  }
  const patches = (presets || []).slice(0, target.slotCount).map((p) => ({
    name: p?.name || '',
    unpackedBytes: normalize242(p?.patchData?.unpackedBytes),
    params: p?.patchData?.params || {},
  }));
  const proCount = patches.filter((p) => Object.keys(p.params || {}).length > 0).length;
  const msg = proCount > 0
    ? `${proCount} Pro patches will be converted to classic DM12 SysEx and overwrite HW ${target.label}.`
    : `Overwrite physical hardware ${target.label} with ${patches.length} presets?`;
  const ok = await openHwConfirmDialog({
    title: `Send to ${meta.displayName} ${target.label}`,
    message: msg,
    confirmLabel: 'Dump to Hardware',
    cancelLabel: 'Cancel',
  });
  if (!ok) {
    setStatus('Hardware dump cancelled');
    return false;
  }
  const toSend = proCount > 0 && typeof env?.convertBankToClassicDM12 === 'function'
    ? env.convertBankToClassicDM12(null, patches)
    : patches;
  for (let i = 0; i < toSend.length; i++) {
    setTimeout(() => {
      const syx = behringerDm12Contract.buildPatchSysEx(normalize242(toSend[i]?.unpackedBytes), target.slotOffset + i, 0);
      bridge.midiOutput.send(syx);
      if (i === toSend.length - 1) { setStatus(`Sent ${toSend.length} presets to physical HW ${target.label}`); }
    }, i * 40);
  }
  return true;
}

export async function fetchBankFromHardware({ env, meta, driver, target, setStatus, refresh }) {
  const bridge = typeof env?.getBridge === 'function' ? env.getBridge() : null;
  if (!bridge || typeof bridge.requestBankDump !== 'function') {
    setStatus('Hardware MIDI bridge unavailable');
    return 0;
  }
  const letter = target?.id || meta.bankLabels[0] || 'A';
  const slotOffset = Number(target?.slotOffset) || 0;
  const slotCount = Number(target?.slotCount) || meta.programsPerBank;
  setStatus(`Fetching HW Bank ${letter}...`);
  const count = await bridge.requestBankDump(letter, {
    patchSpacingMs: 35, timeoutMs: 45000,
    onProgress: (received, total) => { setStatus(`Fetching HW Bank ${letter} (${received}/${total})`); },
  });
  if (!count) { setStatus(`No patches received from HW Bank ${letter}`); return 0; }
  const serialized = [];
  for (let i = 0; i < slotCount; i++) {
    serialized.push(serializePatchEntry(readSlotPatch(env, slotOffset + i) || { name: `Init ${letter}${String(i + 1).padStart(3, '0')}` }, i));
  }
  const bankName = `${meta.displayName} HW Bank ${letter}`;
  const dir = buildClassifiedFolder({ brand: meta.manufacturer || 'Behringer', modelName: meta.displayName, kind: 'Banks', origin: 'User' });
  const zipBytes = buildAbdbankZipBytes({ bankName, modelId: meta.modelId, brand: meta.manufacturer || 'Behringer', modelName: meta.displayName, origin: 'user', presetFormat: 'sysex', serialized });
  const relPath = `${dir}/hw-bank-${letter.toLowerCase()}.abdbank`;
  await driver.writeFileAtomic(relPath, bytesToBase64(zipBytes), 'base64');
  await refresh();
  setStatus(`Fetched ${count} patches from HW Bank ${letter}`);
  return relPath;
}

export function exportBankFile({ env, meta, bank, presets, setStatus }) {
  const slug = safeSlug(bank?.name, 'bank');
  if (bank?.presetFormat === 'sysex' && typeof env?._buildBankSysex === 'function') {
    const syx = env._buildBankSysex((presets || []).map((p) => ({ name: p?.name || '', unpackedBytes: normalize242(p?.patchData?.unpackedBytes) })));
    triggerBrowserDownload(new Blob([syx], { type: 'application/octet-stream' }), `${slug}.syx`);
    setStatus(`Exported ${slug}.syx`);
    return;
  }
  const serialized = (presets || []).map((p, i) => serializePatchEntry(p?.patchData || p, i));
  const zip = buildAbdbankZipBytes({ bankName: bank?.name || slug, modelId: meta.modelId, origin: bank?.origin || 'user', presetFormat: bank?.presetFormat || 'native', serialized });
  triggerBrowserDownload(new Blob([zip], { type: 'application/zip' }), `${slug}.abdbank`);
  setStatus(`Exported ${slug}.abdbank`);
}

export function exportPresetFile({ preset, slotIdx, setStatus }) {
  const num = String((Number(slotIdx) || 0) + 1).padStart(3, '0');
  const slug = `${num}_${safeSlug(preset?.name, 'patch')}`;
  if (preset?.isPro) {
    const payload = { name: preset?.name || 'AbyssMind Patch', targetModel: 'AbyssMind Pro', isAdvanced: true, params: preset?.patchData?.params || {}, unpackedBytes: Array.from(normalize242(preset?.patchData?.unpackedBytes)) };
    triggerBrowserDownload(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }), `${slug}.abyss.json`);
    setStatus(`Exported ${slug}.abyss.json`);
    return;
  }
  const syx = behringerDm12Contract.buildPatchSysEx(normalize242(preset?.patchData?.unpackedBytes), Number(slotIdx) || 0, 0);
  triggerBrowserDownload(new Blob([syx], { type: 'application/octet-stream' }), `${slug}.syx`);
  setStatus(`Exported ${slug}.syx`);
}

export function exportPresetAsClassicSyx({ env, preset, slotIdx, setStatus }) {
  const num = String((Number(slotIdx) || 0) + 1).padStart(3, '0');
  const slug = `${num}_${safeSlug(preset?.name, 'patch')}`;
  const patchObj = { name: preset?.name || 'Patch', unpackedBytes: normalize242(preset?.patchData?.unpackedBytes), params: preset?.patchData?.params || {} };
  const converted = typeof env?.convertPatchToClassicDM12 === 'function' ? env.convertPatchToClassicDM12(patchObj) : patchObj;
  const syx = behringerDm12Contract.buildPatchSysEx(normalize242(converted?.unpackedBytes), Number(slotIdx) || 0, 0);
  triggerBrowserDownload(new Blob([syx], { type: 'application/octet-stream' }), `${slug}_classic.syx`);
  setStatus(`Exported ${slug}_classic.syx`);
}

export async function createNewUserBank({ meta, driver, refresh, setStatus }) {
  const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, '');
  const bankName = `User Bank ${stamp}`;
  const serialized = Array.from({ length: meta.programsPerBank }, (_, i) => serializePatchEntry({ name: `Init ${String(i + 1).padStart(3, '0')}` }, i));
  const dir = buildClassifiedFolder({ brand: 'ABDSynths', modelName: 'ABDEep', kind: 'Banks', origin: 'User' });
  const zipBytes = buildAbdbankZipBytes({ bankName, modelId: 'abd-abyssmind-pro', brand: 'ABDSynths', modelName: 'ABDEep', origin: 'user', presetFormat: 'native', serialized });
  const relPath = `${dir}/user-bank-${stamp}.abdbank`;
  await driver.writeFileAtomic(relPath, bytesToBase64(zipBytes), 'base64');
  await refresh();
  setStatus(`Created ${bankName}`);
  return relPath;
}

export async function deleteUserBank({ bank, driver, refresh, setStatus }) {
  if (!bank || bank.isBuiltIn) { setStatus('Factory banks are read-only'); return false; }
  await (driver.deleteItem || driver.deleteFile)?.(bank.relPath);
  await refresh();
  setStatus(`Deleted ${bank.name}`);
  return true;
}
