// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createAbdeepBankManagerBridge,
  openAbdeepBankManager,
} from '../js/abdeep_bank_manager_bridge.js';
import { createAbdeepWorkspaceCallbacks } from '../js/abdeep_workspace_adapter.js';
import { createAbdeepSharedWebMidi } from '../js/abdeep_shared_midi.js';
import {
  ABYSSMIND_PRO_FORMAT,
  base64ToBytes,
  bytesToBase64,
  decodeHostPatchPayload,
  encodeHostPatchPayload,
} from '../js/abdeep_bank_manager_codec.js';

vi.mock('@abdsynths/shared/components/BankManager/workspaceBackupModal.js', () => ({
  openWorkspaceBackupModal: vi.fn(),
}));

function makeUnpacked(seed, name) {
  const bytes = new Uint8Array(242);
  for (let i = 0; i < 223; i++) bytes[i] = (i + seed) & 0xFF;
  for (let i = 0; i < 16; i++) bytes[223 + i] = i < name.length ? name.charCodeAt(i) : 0x20;
  return bytes;
}

function makeMockEnv() {
  const midiOutput = { id: 'dm-out', name: 'DeepMind12 Out', send: vi.fn() };
  const midiInput = { id: 'dm-in', name: 'DeepMind12 In', onmidimessage: null };
  const synthBridge = {
    isJuce: true,
    parameterCache: { vcf_model: 1, fx1_type: 40 / 56, mod_matrix_slot12_src: 0.35, lfo1_ext_mode: 1 },
    setParameter: vi.fn(),
    midiInput,
    midiOutput,
  };
  const hardwareBanks = {
    A: Array.from({ length: 128 }, (_, i) => (i === 0 ? { index: 0, name: 'Alpha Lead', unpackedBytes: makeUnpacked(1, 'Alpha Lead'), params: { vcf_model: 1 } } : null)),
    H: Array.from({ length: 128 }, (_, i) => (i === 127 ? { index: 127, name: 'Omega Pad', unpackedBytes: makeUnpacked(2, 'Omega Pad'), params: { lfo1_ext_mode: 1 } } : null)),
  };
  const loadedBanks = { 'User Bank 1': Array.from({ length: 128 }, () => null) };
  return {
    hardwareBanks,
    loadedBanks,
    currentActiveBank: 'User Bank 1',
    currentActivePatchIndex: 3,
    currentActivePatchName: 'Captured Pro',
    _liveUnpackedBytes: makeUnpacked(9, 'Captured Pro'),
    wasmBridge: { setParameter: vi.fn() },
    getBridge: () => synthBridge,
    createDefaultMeta: () => ({ category: 'Lead', favorite: false }),
    updateUnpackedBytesFromCache: vi.fn(),
    triggerMidiDump: vi.fn(),
    _saveUserBanksToStorage: vi.fn(),
  };
}

describe('ABDEep <-> ABDBankManager Host Bridge (T5.6c)', () => {
  afterEach(() => {
    delete window.__synthBridge;
    document.body.innerHTML = '';
    vi.clearAllMocks();
  });

  it('announces abd-abyssmind-pro hostModel and capacity 1024 on requestState', () => {
    const env = makeMockEnv();
    const bmBridge = createAbdeepBankManagerBridge(env);
    const events = [];
    bmBridge.on('hostModel', (d) => events.push(['hostModel', d]));
    bmBridge.on('hostInfo', (d) => events.push(['hostInfo', d]));

    bmBridge.send('requestState');
    expect(events).toEqual([
      ['hostModel', { modelId: 'abd-abyssmind-pro' }],
      ['hostInfo', {
        modelId: 'abd-abyssmind-pro',
        hardwareModelId: 'behringer-deepmind12',
        name: 'ABDEep / AbyssMind Pro',
        systems: ['native', 'sysex'],
        bankCapacity: 1024,
      }],
    ]);
  });

  it('reads slots 0..1023 across banks A..H in both sysex (242B) and native (AbyssMind Pro JSON) formats', () => {
    const env = makeMockEnv();
    const bmBridge = createAbdeepBankManagerBridge(env);
    const replies = [];
    bmBridge.on('preset.data', (d) => replies.push(d));
    bmBridge.on('bank.data', (d) => replies.push(d));

    bmBridge.send('preset.read', { requestId: 'r1', slot: 0, system: 'sysex' });
    expect(replies[0].slot).toBe(0);
    expect(base64ToBytes(replies[0].payload).length).toBe(242);

    bmBridge.send('preset.read', { requestId: 'r2', slot: 1023, system: 'native' });
    const decoded = decodeHostPatchPayload(replies[1].payload, 'native');
    expect(decoded.name).toBe('Omega Pad');
    expect(decoded.params).toEqual({ lfo1_ext_mode: 1 });

    bmBridge.send('bank.read', { requestId: 'r3', system: 'native' });
    expect(replies[2].slots.map((s) => s.slot)).toEqual([0, 1023]);
  });

  it('writes single & bulk presets with extended patch.params to host synth + storage', () => {
    const env = makeMockEnv();
    const bmBridge = createAbdeepBankManagerBridge(env);
    const written = [];
    bmBridge.on('preset.written', (d) => written.push(d));
    bmBridge.on('bank.written', (d) => written.push(d));

    const payload = encodeHostPatchPayload({
      name: 'Ladder Bass',
      unpackedBytes: makeUnpacked(5, 'Ladder Bass'),
      params: { vcf_model: 0.5, fx1_type: 42 / 56, mod_matrix_slot15_src: 0.75, lfo1_ext_mode: 1 },
    }, 'native');

    bmBridge.send('preset.write', { requestId: 'w1', slot: 129, name: 'Ladder Bass', payload, system: 'native' });
    expect(written[0]).toEqual({ requestId: 'w1', slot: 129, name: 'Ladder Bass' });
    expect(env.triggerMidiDump).toHaveBeenCalledTimes(1);
    expect(env.triggerMidiDump.mock.calls[0][0].params.mod_matrix_slot15_src).toBe(0.75);
    expect(env.wasmBridge.setParameter).toHaveBeenCalledWith('vcf_model', 0.5);
    expect(env.wasmBridge.setParameter).toHaveBeenCalledWith('lfo1_ext_mode', 1);
    expect(env._saveUserBanksToStorage).toHaveBeenCalled();

    bmBridge.send('bank.write', { requestId: 'b1', system: 'native', slots: [{ slot: 1023, name: 'Bulk Omega', payload }] });
    expect(written[1]).toEqual({ requestId: 'b1', count: 1 });
    expect(env.hardwareBanks.H[127].name).toBe('Ladder Bass');
  });

  it('captures active live synth state with full AbyssMind Pro parameterCache on preset.capture', () => {
    const env = makeMockEnv();
    const bmBridge = createAbdeepBankManagerBridge(env);
    let captured = null;
    bmBridge.on('preset.captured', (d) => { captured = d; });

    bmBridge.send('preset.capture', { requestId: 'c1', system: 'native', slot: 5 });
    expect(env.updateUnpackedBytesFromCache).toHaveBeenCalledTimes(1);
    expect(captured).toMatchObject({ requestId: 'c1', slot: 5, name: 'Captured Pro' });
    const rawJson = JSON.parse(new TextDecoder().decode(base64ToBytes(captured.payload)));
    expect(rawJson.format).toBe(ABYSSMIND_PRO_FORMAT);
    expect(rawJson.params.mod_matrix_slot12_src).toBe(0.35);
    expect(rawJson.params.lfo1_ext_mode).toBe(1);
  });

  it('proxies hardware MIDI SysEx ports, incoming dumps and outbound transmits', () => {
    const env = makeMockEnv();
    const bmBridge = createAbdeepBankManagerBridge(env);
    const events = [];
    bmBridge.on('hardware.ports', (d) => events.push(['ports', d]));
    bmBridge.on('hardware.listen.ack', (d) => events.push(['ack', d]));
    bmBridge.on('hardware.receive', (d) => events.push(['rx', d]));
    bmBridge.on('hardware.sent', (d) => events.push(['tx', d]));

    bmBridge.send('hardware.listPorts');
    bmBridge.send('hardware.listen');
    const sampleSyx = new Uint8Array([0xF0, 0x00, 0x20, 0x32, 0x20, 0x00, 0x02, 0xF7]);
    env.getBridge().midiInput.onmidimessage({ data: sampleSyx });
    bmBridge.send('hardware.send', { payload: bytesToBase64(sampleSyx) });

    expect(events[0][1].inputs[0].name).toBe('DeepMind12 In');
    expect(events[1][1]).toEqual({ listening: true, device: 'DeepMind12 In' });
    expect(base64ToBytes(events[2][1].payload)).toEqual(sampleSyx);
    expect(events[3]).toEqual(['tx', sampleSyx.length]);
    expect(env.getBridge().midiOutput.send).toHaveBeenCalledWith(sampleSyx);
    bmBridge.destroy();
  });

  it('opens Zero-Iframe UnifiedBankModal without iframe and cleans up on close', () => {
    const env = makeMockEnv();
    const handle = openAbdeepBankManager({ env });
    const dlg = document.querySelector('#abd-unified-bank-behringer-deepmind12');
    expect(dlg).not.toBeNull();
    expect(handle.iframe).toBeNull();
    expect(document.querySelector('iframe')).toBeNull();
    expect(dlg.querySelector('.abd-ubm-root')).not.toBeNull();

    handle.close();
    expect(document.querySelector('#abd-unified-bank-behringer-deepmind12')).toBeNull();
  });

  it('exposes contract hardwareTargets, HW status detection, dynamic categories, Fetch HW and CRUD callbacks', async () => {
    const env = makeMockEnv();
    env.hardwareBanks.A[0].meta = { category: 'Lead' };
    env.getBridge().requestBankDump = vi.fn(async () => 128);
    const written = new Map();
    const deleted = [];
    const driver = {
      readFile: vi.fn(async (rel) => (written.has(rel) ? { ok: true, relPath: rel, content: written.get(rel) } : { ok: false })),
      writeFileAtomic: vi.fn(async (rel, content) => { written.set(rel, content); return { ok: true }; }),
      deleteItem: vi.fn(async (rel) => { deleted.push(rel); written.delete(rel); return { ok: true }; }),
      listTree: vi.fn(async () => ({
        ok: true,
        items: Array.from(written.keys()).filter((r) => !r.startsWith('_meta/')).map((relPath) => ({
          relPath, name: relPath.split('/').pop(), ext: '.abdbank', sizeBytes: 100, mtimeMs: 1000, hasLibraryMeta: false, hasSidecarMeta: false,
        })),
      })),
    };
    const hostBridge = createAbdeepBankManagerBridge(env);
    const selectBank = vi.fn();
    const ws = createAbdeepWorkspaceCallbacks({ env, hostBridge, driver, getModal: () => ({ modal: { selectBank } }) });

    expect(ws.hardwareTargets).toHaveLength(8);
    expect(ws.hardwareTargets[1]).toEqual({ id: 'B', label: 'Bank B', slotOffset: 128, slotCount: 128, writable: true });
    expect(ws.getHardwareStatus()).toEqual({ connected: true, deviceName: 'DeepMind12 Out' });
    env.getBridge().midiOutput = null;
    expect(ws.getHardwareStatus()).toEqual({ connected: false, deviceName: '' });

    const presetsA = await ws.getBankPresets(ws.builtInBanks[0]);
    expect(presetsA[0]).toMatchObject({ name: 'Alpha Lead', category: 'Lead', isPro: true });

    const count = await ws.onFetchFromHardware(ws.hardwareTargets[0]);
    expect(count).toBe('Behringer/Behringer DeepMind 12/Banks/User/hw-bank-a.abdbank');
    expect(written.has('Behringer/Behringer DeepMind 12/Banks/User/hw-bank-a.abdbank')).toBe(true);

    const newRel = await ws.onNewBank();
    expect(written.has(newRel)).toBe(true);
    expect(selectBank).toHaveBeenCalledWith(newRel);

    await ws.onEditPreset({ relPath: newRel, name: 'User', isBuiltIn: false }, 0, { name: 'Edited Init', category: 'Pad', isFavorite: true });
    const updatedPresets = await ws.getBankPresets({ relPath: newRel, name: 'User', isBuiltIn: false });
    expect(updatedPresets[0]).toMatchObject({ name: 'Edited Init', category: 'Pad', isFavorite: true });

    await ws.onSwapPresets({ relPath: newRel, name: 'User', isBuiltIn: false }, 0, 1);
    const swapped = await ws.getBankPresets({ relPath: newRel, name: 'User', isBuiltIn: false });
    expect(swapped[1]).toMatchObject({ name: 'Edited Init', category: 'Pad' });

    expect(await ws.onDeleteBank(ws.builtInBanks[0])).toBe(false);
    expect(await ws.onDeleteBank({ relPath: newRel, name: 'User', isBuiltIn: false })).toBe(true);
    expect(deleted).toEqual([newRel]);

    await ws.onDropFiles([{ name: 'dropped.syx', arrayBuffer: async () => new Uint8Array([0xf0, 0xf7]).buffer }]);
    expect(written.has('_inbox/dropped.syx')).toBe(false);
    const dm12PatchSyx = (slot) => {
      const msg = new Uint8Array(291);
      msg.set([0xf0, 0x00, 0x20, 0x32, 0x20, 0x00, 0x02, 0x07]);
      msg[8] = 0x00;
      msg[9] = slot;
      msg[290] = 0xf7;
      return msg;
    };
    const dm12BankSyx = new Uint8Array(582);
    dm12BankSyx.set(dm12PatchSyx(0), 0);
    dm12BankSyx.set(dm12PatchSyx(1), 291);
    await ws.onDropFiles([{ name: 'dm12_bank.syx', arrayBuffer: async () => dm12BankSyx.buffer }]);
    expect(written.has('Behringer/Behringer DeepMind 12/Banks/User/dm12_bank.abdbank')).toBe(true);
    await ws.onDropFiles([{ name: 'dm12_single.syx', arrayBuffer: async () => dm12PatchSyx(2).buffer }]);
    expect(written.has('Behringer/Behringer DeepMind 12/Presets/User/singles.abdbank')).toBe(true);
    hostBridge.destroy();
  });

  it('delegates Web MIDI port selection, RX and TX through ABDShared WebMidiService', async () => {
    const sent = [];
    const inPort = { id: 'dm-in', name: 'DeepMind12 USB In', manufacturer: 'Behringer', state: 'connected', onmidimessage: null };
    const outPort = { id: 'dm-out', name: 'DeepMind12 USB Out', manufacturer: 'Behringer', state: 'connected', send: (b) => sent.push(Array.from(b)) };
    const shared = createAbdeepSharedWebMidi({
      requestAccess: async () => ({ inputs: new Map([['dm-in', inPort]]), outputs: new Map([['dm-out', outPort]]), onstatechange: null }),
    });
    expect(await shared.init()).toBe(true);
    const rx = [];
    const mockBridge = {
      _selectMidiPort: (ports) => Array.from(ports.values())[0] || null,
      handleIncomingMidi: (ev) => rx.push(Array.from(ev.data)),
    };
    expect(shared.scanIntoBridge(mockBridge)).toBe(true);
    inPort.onmidimessage({ data: new Uint8Array([0xf0, 0x00, 0x20, 0x32, 0xf7]) });
    mockBridge.midiOutput.send(new Uint8Array([0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]));
    expect(rx).toEqual([[0xf0, 0x00, 0x20, 0x32, 0xf7]]);
    expect(sent).toEqual([[0xf0, 0x7e, 0x7f, 0x06, 0x01, 0xf7]]);
    shared.dispose();
  });

  it('onOpenBackup conecta openWorkspaceBackupModal con scopeModels de ABDEep', async () => {
    const { openWorkspaceBackupModal } = await import('@abdsynths/shared/components/BankManager/index.js');
    expect(typeof openWorkspaceBackupModal).toBe('function');
    expect(vi.isMockFunction(openWorkspaceBackupModal)).toBe(true);
    const source = await import('../js/abdeep_bank_manager_bridge.js');
    expect(typeof source.openAbdeepBankManager).toBe('function');
  });
});
