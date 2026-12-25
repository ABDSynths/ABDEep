/**
 * ABDEep -- js/abdeep_shared_midi.js
 * Singleton WebMidiService (@abdsynths/shared) para reemplazar el acceso Web MIDI directo de DualMidiBridge.
 */

import { createWebMidiService } from '@abdsynths/shared/utils/Midi/webMidiService.js';

export function createAbdeepSharedWebMidi(opts = {}) {
  const service = createWebMidiService({ sysex: true, ...opts });

  const createOutputAdapter = (port) => {
    if (!port) { return null; }
    return {
      id: port.id,
      name: port.name,
      manufacturer: port.manufacturer || '',
      portIndex: port.portIndex,
      send: (bytes) => service.sendRaw(port.portIndex, bytes),
    };
  };

  const scanIntoBridge = (bridge) => {
    if (!bridge || !service.initialized) { return false; }
    if (typeof bridge._unsubSharedMidiIn === 'function') {
      bridge._unsubSharedMidiIn();
      bridge._unsubSharedMidiIn = null;
    }
    const outs = new Map(service.getOutputs().map((p) => [p.id || p.portIndex, p]));
    const ins = new Map(service.getInputs().map((p) => [p.id || p.portIndex, p]));
    const outPort = bridge._selectMidiPort(outs, 'output');
    const inPort = bridge._selectMidiPort(ins, 'input');
    bridge.midiOutput = createOutputAdapter(outPort);
    bridge.midiInput = inPort || null;
    if (inPort) {
      bridge._unsubSharedMidiIn = service.onMidiInput((portIdx, data) => {
        if (portIdx === inPort.portIndex) { bridge.handleIncomingMidi({ data }); }
      });
    }
    return Boolean(bridge.midiOutput || bridge.midiInput);
  };

  return {
    service,
    get initialized() { return service.initialized; },
    init: () => service.init(),
    getInputs: () => service.getInputs(),
    getOutputs: () => service.getOutputs(),
    onDeviceChange: (cb) => service.onDeviceChange(cb),
    onMidiInput: (cb) => service.onMidiInput(cb),
    sendRaw: (portIdx, bytes) => service.sendRaw(portIdx, bytes),
    createOutputAdapter,
    scanIntoBridge,
    dispose: () => service.dispose(),
  };
}

if (typeof window !== 'undefined' && !window.__abdSharedWebMidi) {
  window.__abdSharedWebMidi = createAbdeepSharedWebMidi();
}
