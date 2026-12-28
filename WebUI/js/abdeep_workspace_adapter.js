/**
 * ABDEep -- js/abdeep_workspace_adapter.js
 * Adaptador dirigido por ModelContract para <BanksRoot>, .abdbank ZIP reales y volcado hardware.
 */

import { createWorkspaceStorageDriver } from '@abdsynths/shared/utils/BanksStorage/index.js';
import { resolveContractMeta, createContractSysexDetector } from '@abdsynths/shared/components/BankManager/contractBankHelper.js';
import behringerDm12Contract from '@abdsynths/shared/bank-manager-contracts/Models/behringer-dm12.ts';
import deepmindCoverUrl from '@abdsynths/shared/assets/models/behringer-deepmind12.webp';
import behringerLogoUrl from '@abdsynths/shared/assets/brands/behringer-logo-white.svg';
import {
  base64ToBytes, buildClassifiedFolder, bytesToBase64, classifyBank, createFormatImporterRegistry,
  encodeCoverToWebpDataUrl, parseAbdbankBytes, scanWorkspace, smartImportFiles,
} from '@abdsynths/bank-manager-workspace';
import { applyExtendedProParams, encodeHostPatchPayload, normalize242, readSlotPatch } from './abdeep_bank_manager_codec.js';
import { buildAbdbankZipBytes, serializePatchEntry, swapUserBankPresets, updateUserBankPreset } from './abdeep_bank_edit_ops.js';
import {
  createNewUserBank, deleteUserBank, exportBankFile, exportPresetAsClassicSyx,
  exportPresetFile, fetchBankFromHardware, getHardwareStatus, sendBankToHardware,
} from './abdeep_bank_io_adapter.js';

const dec = new TextDecoder();

function detectIsPro(env, patch) {
  if (typeof env?.inspectPatchAdvancedFeatures === 'function') {
    return Boolean(env.inspectPatchAdvancedFeatures(patch)?.isAdvanced);
  }
  return Boolean(patch?.params && Object.keys(patch.params).length > 0);
}

function mapPresetRow(env, meta, p, i) {
  return {
    index: i, slotLabel: meta.getProgramAddress(i), name: p?.name || `Patch ${i + 1}`,
    category: p?.meta?.category || p?.category || '', isPro: detectIsPro(env, p),
    isFavorite: Boolean(p?.isFavorite || p?.meta?.favorite), patchData: p,
  };
}

export function createAbdeepWorkspaceCallbacks({ env, hostBridge, driver: customDriver, getModal }) {
  const meta = resolveContractMeta(behringerDm12Contract);
  const scopeModels = Array.from(new Set([...meta.scopeModels, 'abd-abyssmind-pro', 'behringer-dm12']));
  const modelCatalog = [
    { modelId: 'abd-abyssmind-pro', brand: 'ABDSynths', modelName: 'ABDEep', compatibleModels: ['behringer-deepmind12'], brandLogoUrl: '', modelCoverUrl: deepmindCoverUrl },
    { modelId: meta.modelId, brand: meta.manufacturer || 'Behringer', modelName: meta.displayName, compatibleModels: ['abd-abyssmind-pro'], brandLogoUrl: behringerLogoUrl, modelCoverUrl: deepmindCoverUrl },
  ];
  const driver = customDriver || createWorkspaceStorageDriver();
  const registry = createFormatImporterRegistry({ detectSysexModel: createContractSysexDetector([behringerDm12Contract]) });
  const setStatus = (msg) => { getModal()?.modal?.setStatus?.(msg); };
  const refresh = async () => {
    try {
      const data = await scanWorkspace({ driver, registry, scopeModels, modelCatalog });
      getModal()?.modal?.setWorkspaceData?.(data);
    } catch (err) { setStatus(`Workspace scan error: ${err?.message || 'failed'}`); }
  };

  const builtInBanks = meta.hardwareTargets.map((tgt, idx) => ({
    relPath: `__builtin__/${meta.modelId}-bank-${tgt.id.toLowerCase()}`,
    name: `${meta.displayName} Factory ${tgt.label}`,
    modelId: meta.modelId, brand: meta.manufacturer || 'Behringer', modelName: meta.displayName, origin: 'official', author: meta.manufacturer,
    description: `Official ${meta.displayName} Factory ${tgt.label} (${tgt.slotCount} presets)`,
    tags: ['factory', `bank-${tgt.id.toLowerCase()}`], presetFormat: 'sysex',
    isBuiltIn: true, bankLetter: tgt.id, slotOffset: idx * meta.programsPerBank,
  }));

  const getBankPresets = async (bank) => {
    if (bank?.isBuiltIn) {
      const baseSlot = Number(bank.slotOffset) || 0;
      return Array.from({ length: meta.programsPerBank }, (_, i) => mapPresetRow(env, meta, readSlotPatch(env, baseSlot + i), i));
    }
    if (bank?.relPath && /\.abdbank$/i.test(bank.relPath)) {
      const res = await driver.readFile(bank.relPath, 'base64');
      if (res?.ok) {
        const parsed = parseAbdbankBytes(base64ToBytes(res.content), bank.name);
        const bankBytes = parsed?.entries?.get('patches/bank.json');
        const arr = bankBytes ? JSON.parse(dec.decode(bankBytes)) : (Array.isArray(parsed?.manifest?.patches) ? parsed.manifest.patches : []);
        return arr.map((p, i) => mapPresetRow(env, meta, p, i));
      }
    }
    if (bank?.relPath && /\.json$/i.test(bank.relPath)) {
      const res = await driver.readFile(bank.relPath, 'utf8');
      if (res?.ok) {
        const parsed = JSON.parse(res.content);
        const arr = Array.isArray(parsed.patches) ? parsed.patches : (parsed.patch ? [parsed.patch] : []);
        return arr.map((p, i) => mapPresetRow(env, meta, p, i));
      }
    }
    return [];
  };

  const importFiles = async (files) => {
    const res = await smartImportFiles({ files, driver, registry, modelCatalog, scopeModels, activeModelId: meta.modelId });
    await refresh();
    if (res.imported.length === 1 && res.imported[0]?.relPath) { await getModal()?.modal?.selectBank?.(res.imported[0].relPath); }
    if (res.summary) { setStatus(res.summary); }
  };

  return {
    meta, scopeModels, modelCatalog, hardwareTargets: meta.hardwareTargets, hardwareContracts: [behringerDm12Contract],
    modelCoverUrl: deepmindCoverUrl, refresh, builtInBanks, getBankPresets, encodeCover: encodeCoverToWebpDataUrl,
    getHardwareStatus: () => getHardwareStatus(env, meta), useWebMidiFallback: true,
    onTargetChange: (tgt) => { if (tgt) { setStatus(`Target: ${tgt.label}`); } },
    onRefresh: refresh,
    onPickFolder: async () => {
      try { const res = await driver.pickBanksRootDir?.(); await refresh(); setStatus(`Folder linked: ${res?.banksRootDir || 'Workspace'}`); }
      catch { /* cancelled or unsupported */ }
    },
    onImport: () => new Promise((resolve) => {
      const inp = document.createElement('input');
      inp.type = 'file'; inp.multiple = true; inp.accept = '.zip,.abdbank,.syx,.mid,.json';
      inp.onchange = async () => { await importFiles(inp.files); resolve(); }; inp.click();
    }),
    onDropFiles: importFiles,
    onLoadSlot: (preset, idx, bank) => {
      const patchIdx = Number.isFinite(Number(idx)) ? Number(idx) : Number(preset?.index || 0);
      if (bank?.isBuiltIn && bank.bankLetter) {
        const baseSlot = Number(bank.slotOffset) || 0;
        env?._onProgramChanged?.(bank.bankLetter, patchIdx);
        const livePatch = readSlotPatch(env, baseSlot + patchIdx);
        if (livePatch) { env?.triggerMidiDump?.(livePatch); applyExtendedProParams(env, livePatch.params); }
        setStatus(`Loaded ${preset?.slotLabel || ''} ${livePatch?.name || preset?.name || ''}`); return;
      }
      const patch = { name: preset?.name || 'Patch', unpackedBytes: normalize242(preset?.patchData?.unpackedBytes), params: preset?.patchData?.params || {} };
      env?.triggerMidiDump?.(patch); applyExtendedProParams(env, patch.params);
      const lcdText = typeof document !== 'undefined' ? document.getElementById('lcd-text') : null;
      if (lcdText) { lcdText.textContent = patch.name.toUpperCase(); }
      setStatus(`Loaded ${patch.name} from ${bank?.name || 'library'}`);
    },
    onLoadBank: async (bank, target) => {
      const tgt = target || meta.hardwareTargets[0];
      const presets = await getBankPresets(bank);
      const slots = presets.slice(0, tgt.slotCount).map((p, i) => ({ slot: tgt.slotOffset + i, name: p.name, payload: encodeHostPatchPayload(p.patchData || p, 'native') }));
      if (slots.length) { hostBridge.send('bank.write', { system: 'native', slots }); }
      env?._onProgramChanged?.(tgt.id, 0);
      setStatus(`Loaded ${slots.length} presets into synth ${tgt.label}`);
    },
    onSendToHardware: meta.supportsHardwareBulk ? async (bank, target) => {
      const presets = await getBankPresets(bank);
      return sendBankToHardware({ env, meta, presets, target: target || meta.hardwareTargets[0], setStatus });
    } : null,
    onFetchFromHardware: meta.supportsHardwareDumpRequest ? async (target) => {
      const relPath = await fetchBankFromHardware({ env, meta, driver, target: target || meta.hardwareTargets[0], setStatus, refresh });
      if (relPath) { await getModal()?.modal?.selectBank?.(relPath); }
      return relPath;
    } : null,
    onExportBank: (bank, presets) => exportBankFile({ env, meta, bank, presets, setStatus }),
    onExportPreset: (preset, slotIdx) => exportPresetFile({ preset, slotIdx, setStatus }),
    onConvertExportSyx: (preset, slotIdx) => exportPresetAsClassicSyx({ env, preset, slotIdx, setStatus }),
    getPresetBytes: (preset, slotIdx) => preset?.patchData?.rawData || behringerDm12Contract.buildPatchSysEx(normalize242(preset?.patchData?.unpackedBytes), Number(slotIdx) || 0, 0),
    onEditPreset: (bank, slotIdx, patchUpdate) => updateUserBankPreset({ bank, slotIdx, patchUpdate, driver, refresh, setStatus }),
    onSwapPresets: (bank, fromIdx, toIdx) => swapUserBankPresets({ bank, fromIdx, toIdx, driver, refresh, setStatus }),
    onNewBank: async () => {
      const relPath = await createNewUserBank({ meta, driver, refresh, setStatus });
      if (relPath) { await getModal()?.modal?.selectBank?.(relPath); }
      return relPath;
    },
    onDeleteBank: (bank) => deleteUserBank({ bank, driver, refresh, setStatus }),
    onSaveBank: async (target) => {
      const tgt = target || meta.hardwareTargets[0];
      const serialized = [];
      for (let i = 0; i < tgt.slotCount; i++) { const p = readSlotPatch(env, tgt.slotOffset + i); if (p) { serialized.push(serializePatchEntry(p, i)); } }
      const bankName = `${meta.displayName} ${tgt.label}`;
      const hasPro = serialized.some((p) => Object.keys(p.params || {}).length > 0);
      const tgtCat = hasPro ? modelCatalog[0] : modelCatalog[1];
      const zipBytes = buildAbdbankZipBytes({ bankName, modelId: tgtCat.modelId, brand: tgtCat.brand, modelName: tgtCat.modelName, origin: 'user', presetFormat: hasPro ? 'native' : 'sysex', serialized });
      const relPath = `${buildClassifiedFolder({ brand: tgtCat.brand, modelName: tgtCat.modelName, kind: 'Banks', origin: 'User' })}/bank-${tgt.id.toLowerCase()}.abdbank`;
      await driver.writeFileAtomic(relPath, bytesToBase64(zipBytes), 'base64');
      await refresh(); await getModal()?.modal?.selectBank?.(relPath);
      setStatus(`Saved ${bankName}.abdbank (${serialized.length} presets)`);
    },
    onSaveProperties: async (payload, bank) => { const cat = modelCatalog.find((m) => m.modelId === (payload.modelId || bank.modelId)) || modelCatalog[1]; await classifyBank({ driver, relPath: bank.relPath, metadata: { ...payload, modelId: cat.modelId, brand: cat.brand, modelName: cat.modelName, kind: bank.kind || 'Banks' }, moveFile: payload.moveFile }); await refresh(); setStatus(`Updated: ${payload.displayName || bank.name}`); },
    onClassifyUnclassified: async (item, payload) => { const cat = modelCatalog.find((m) => m.modelId === payload.modelId) || modelCatalog[1]; await classifyBank({ driver, relPath: item.relPath, metadata: { ...payload, brand: cat.brand, modelName: cat.modelName, kind: 'Banks' }, moveFile: payload.moveFile !== false }); await refresh(); setStatus(`Classified ${item.name}`); },
    onOrganize: async (items) => { for (const b of items || []) { const cat = modelCatalog.find((m) => m.modelId === b.modelId) || modelCatalog[1]; await classifyBank({ driver, relPath: b.relPath, metadata: { modelId: cat.modelId, brand: cat.brand, modelName: cat.modelName, kind: b.kind || 'Banks', origin: b.origin || 'User', libraryName: b.libraryName }, moveFile: true }); } await refresh(); setStatus(`Organized ${items?.length || 0} bank(s)`); },
  };
}
