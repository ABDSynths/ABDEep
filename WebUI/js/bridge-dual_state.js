/**
 * @purpose Default internal state initializer for DualMidiBridge constructor.
 * Extracted from bridge-dual.js for modularization.
 */

(function() {
    'use strict';

    function initDualMidiBridgeState(bridge) {
        bridge._isJuce = false;
        bridge.midiAccess = null;
        bridge.midiOutput = null;
        bridge.midiInput = null;
        bridge.midiChannel = 1; // Canal MIDI base (1-16)
        bridge.parameterCache = {};
        bridge._globalParams = {};
        bridge.onParameterChangedCallbacks = [];

        // Sistema de peticiones SysEx con timeout
        bridge._pendingSysExRequests = [];
        bridge._connected = false;

        // Variables de MIDI Learn
        bridge.midiLearnActive = false;
        bridge.midiLearnTargetParam = null;
        bridge.midiLearnPendingCC = null;
        bridge.midiLearnMappings = {};
        bridge.midiLearnChangeCallbacks = [];

        // Info de hardware capturada
        bridge._hardwareInfo = {
            hostVersion: '-',
            voiceVersion: '-',
            dspVersion: '-',
            bootVersion: '-',
            wifiVersion: '-',
            deviceId: '0',
            midiChannel: 1,
            connectionType: '-',
            globalDumpBytes: null
        };

        // Cache de envío de NRPN
        bridge._lastNrpnMsb = null;
        bridge._lastNrpnLsb = null;
        bridge._lastNrpnValue = null;
        bridge._lastNrpnByte = null;

        // Estado NRPN entrante (para decode desde hardware)
        bridge._nrpnInMsb = null;      // último CC99 recibido
        bridge._nrpnInLsb = null;      // último CC98 recibido
        bridge._nrpnInDataMsb = 0;     // último CC6 recibido
        bridge._nrpnInTimestamp = 0;   // timestamp del último CC99/CC98

        // Tráfico NRPN
        bridge._nrpnTxBytes = 0;
        bridge._nrpnRxBytes = 0;
        bridge._nrpnPktCount = 0;
        bridge._nrpnTrafficCallbacks = [];

        // Estado de cambio de banco/programa para auto-dump
        bridge._lastBankSelectMSB = null;
        bridge._lastBankSelectLSB = null;
        bridge._lastProgramChange = null;
        bridge._autoDumpTimer = null;

        // Colección de bank dump
        bridge._bankDumpInProgress = false;
        bridge._bankDumpCallback = null;
        bridge._bankDumpCancel = false;
        bridge._bankDumpResolve = null;
        bridge._bankDumpTimeout = null;
    }

    if (typeof window !== 'undefined') {
        window._initDualMidiBridgeState = initDualMidiBridgeState;
    }
    globalThis._initDualMidiBridgeState = initDualMidiBridgeState;
})();
