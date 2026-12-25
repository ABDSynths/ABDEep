/**
 * ABDEep -- js/abdeep_bank_edit_ops.js
 * Operaciones de edicion y reordenamiento sobre bancos .abdbank de usuario en ABDEep.
 */

import { base64ToBytes, bytesToBase64, parseAbdbankBytes, writeZipStoreEntries } from '@abdsynths/bank-manager-workspace';
import behringerDm12Contract from '@abdsynths/shared/bank-manager-contracts/Models/behringer-dm12.ts';
import { normalize242 } from './abdeep_bank_manager_codec.js';

const enc = new TextEncoder();
const dec = new TextDecoder();

export function serializePatchEntry(p, idx) {
  return {
    index: idx,
    name: p?.name || `Patch ${idx + 1}`,
    unpackedBytes: Array.from(normalize242(p?.unpackedBytes)),
    params: p?.params && typeof p.params === 'object' ? { ...p.params } : {},
    category: p?.meta?.category || p?.category || '',
    isFavorite: Boolean(p?.isFavorite || p?.meta?.favorite),
  };
}

export function buildAbdbankZipBytes({ bankName, modelId, brand = '', modelName = '', kind = 'Banks', origin = 'user', presetFormat = 'sysex', serialized, extraEntries = null }) {
  const manifest = {
    schemaVersion: 2,
    bankName,
    modelId,
    ...(brand ? { brand } : {}),
    ...(modelName ? { modelName } : {}),
    ...(kind ? { kind } : {}),
    origin,
    presetFormat,
    tags: [],
    updatedAt: new Date().toISOString(),
  };
  const map = new Map(extraEntries || []);
  map.set('manifest.json', enc.encode(JSON.stringify(manifest, null, 2)));
  map.set('patches/bank.json', enc.encode(JSON.stringify(serialized)));
  return writeZipStoreEntries(map);
}

async function rewriteUserBankPatches({ bank, driver, mutate, refresh, setStatus, statusMsg }) {
  if (!bank || bank.isBuiltIn || !/\.abdbank$/i.test(bank.relPath || '')) {
    setStatus('Only editable .abdbank user banks can be modified');
    return false;
  }
  const res = await driver.readFile(bank.relPath, 'base64');
  if (!res?.ok) {
    setStatus('Failed to read user bank');
    return false;
  }
  const parsed = parseAbdbankBytes(base64ToBytes(res.content), bank.name);
  const bankBytes = parsed?.entries?.get('patches/bank.json');
  const arr = bankBytes ? JSON.parse(dec.decode(bankBytes)) : [];
  mutate(arr);
  const entries = parsed?.entries instanceof Map ? new Map(parsed.entries) : new Map();
  entries.set('patches/bank.json', enc.encode(JSON.stringify(arr)));
  await driver.writeFileAtomic(bank.relPath, bytesToBase64(writeZipStoreEntries(entries)), 'base64');
  await refresh();
  if (statusMsg) { setStatus(statusMsg); }
  return true;
}

export function updateUserBankPreset({ bank, slotIdx, patchUpdate, driver, refresh, setStatus }) {
  const limit = Number(bank?.slotLimit) || 128;
  if (slotIdx < 0 || slotIdx >= limit) {
    setStatus?.(`Slot ${slotIdx + 1} exceeds bank limit (${limit})`);
    return false;
  }
  return rewriteUserBankPatches({
    bank,
    driver,
    refresh,
    setStatus,
    statusMsg: `Updated slot ${slotIdx + 1}`,
    mutate: (arr) => {
      while (arr.length <= slotIdx) { arr.push(serializePatchEntry({ name: `Init ${arr.length + 1}` }, arr.length)); }
      const cur = arr[slotIdx] || serializePatchEntry({}, slotIdx);
      if (patchUpdate?.pastedPatch) {
        const src = patchUpdate.pastedPatch;
        arr[slotIdx] = serializePatchEntry({ ...src, name: patchUpdate.name || cur.name }, slotIdx);
        return;
      }
      let rawPatch = {};
      if (patchUpdate?.rawData !== undefined) {
        const u8 = patchUpdate.rawData instanceof Uint8Array ? patchUpdate.rawData : new Uint8Array(patchUpdate.rawData);
        const parsedDm = behringerDm12Contract.parseDumpResponse(u8)?.[0];
        rawPatch = {
          rawData: Array.from(u8),
          ...(parsedDm?.rawData ? { unpackedBytes: Array.from(normalize242(parsedDm.rawData)) } : {}),
        };
      }
      arr[slotIdx] = {
        ...cur,
        ...rawPatch,
        ...(patchUpdate?.params !== undefined ? { params: { ...(cur.params || {}), ...patchUpdate.params } } : {}),
        ...(patchUpdate?.name !== undefined ? { name: patchUpdate.name } : {}),
        ...(patchUpdate?.category !== undefined ? { category: patchUpdate.category } : {}),
        ...(patchUpdate?.isFavorite !== undefined ? { isFavorite: Boolean(patchUpdate.isFavorite) } : {}),
      };
    },
  });
}

export function swapUserBankPresets({ bank, fromIdx, toIdx, driver, refresh, setStatus }) {
  return rewriteUserBankPatches({
    bank,
    driver,
    refresh,
    setStatus,
    statusMsg: `Swapped slot ${fromIdx + 1} <-> ${toIdx + 1}`,
    mutate: (arr) => {
      const a = arr[fromIdx];
      const b = arr[toIdx];
      if (!a || !b) { return; }
      arr[fromIdx] = { ...b, index: fromIdx };
      arr[toIdx] = { ...a, index: toIdx };
    },
  });
}
