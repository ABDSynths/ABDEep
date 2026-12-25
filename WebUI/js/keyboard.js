/**
 * @purpose Montaje del keybed COMPARTIDO de la suite (@abdsynths/midi-keyb) en
 * ABDEep: configuracion "full experience" y enrutado de notas del host.
 * @purpose_en ABDEep mount of the shared keyboard component.
 */
import { createKeyboard } from '@abdsynths/midi-keyb';
import '@abdsynths/midi-keyb/keyboard.css';
import '@abdsynths/shared/styles/components/wheels.css';
import {
    bridge,
    hostVelocityCurve,
    readPressureState,
    syncOctaveShift,
} from './keyboard_helpers.js';

let keyboardInstance = null;

const KBD_COLLAPSE_KEY = 'abd-eep-kbd-collapsed';

function applyFooterCollapse(footer, collapsed) {
    if (!footer) { return; }
    footer.classList.toggle('kbd-footer-collapsed', collapsed);
}

function initKeyboardAndWheels() {
    if (keyboardInstance) { return; }
    const container = document.getElementById('piano-keyboard');
    if (!container) { return; }
    const footer = container.closest('.keyboard-container') || container.parentElement;

    keyboardInstance = createKeyboard({
        containerId: 'piano-keyboard',
        wheelPitchId: 'pitch-wheel-container',
        wheelModId: 'mod-wheel-container',
        octUpId: 'oct-up',
        octDownId: 'oct-down',
        ledUpId: 'led-up',
        ledDownId: 'led-down',
        onNoteOn: (note, velocity) => {
            const b = bridge();
            if (!b) { return; }
            const curvedVelocity = hostVelocityCurve(velocity);

            if (!b.isJuce && b._seqEngine && (b.parameterCache['seq_enable'] || 0) > 0.5) {
                b._seqEngine.addHeldNote(note, curvedVelocity);
            }
            if (typeof window._playPolyChordMemory === 'function') {
                if (window._playPolyChordMemory(note, curvedVelocity)) { return; }
            }
            if (typeof window._playChordMemory === 'function') {
                if (window._playChordMemory(note, curvedVelocity)) { return; }
            }
            if (!b.isJuce && b._arpEngine && (b.parameterCache['arp_enable'] || 0) > 0.5) {
                b._arpEngine.addHeldNote(note, curvedVelocity);
                return;
            }
            b.pianoNoteOn(note, curvedVelocity);
        },
        onNoteOff: (note) => {
            const b = bridge();
            if (!b) { return; }

            if (!b.isJuce && b._seqEngine && (b.parameterCache['seq_enable'] || 0) > 0.5) {
                b._seqEngine.removeHeldNote(note);
            }
            if (typeof window._stopPolyChordMemory === 'function') {
                window._stopPolyChordMemory(note);
            }
            if (typeof window._stopChordMemory === 'function') {
                window._stopChordMemory(note);
            }
            if (!b.isJuce && b._arpEngine && (b.parameterCache['arp_enable'] || 0) > 0.5) {
                b._arpEngine.removeHeldNote(note);
                return;
            }
            b.pianoNoteOff(note);
        },
        onPanic: () => {
            const b = bridge();
            if (b && typeof b.panic === 'function') { b.panic(); }
        },
        onSustainChange: (on) => {
            const b = bridge();
            if (b && b.midiOutput && typeof b.midiOutput.send === 'function') {
                const statusByte = 0xB0 | ((b.midiChannel || 1) - 1);
                b.midiOutput.send([statusByte, 64, on ? 127 : 0]);
            }
        },
        onOctaveChange: () => { syncOctaveShift(keyboardInstance); },
        onPitchBend: (norm) => {
            const b = bridge();
            if (!b) { return; }
            const clamped = Math.max(-1, Math.min(1, norm));
            if (b.parameterCache) { b.parameterCache.pitch_bend = (clamped + 1) * 0.5; }
            if (b.midiOutput && typeof b.midiOutput.send === 'function') {
                const statusByte = 0xE0 | ((b.midiChannel || 1) - 1);
                const bend14 = Math.max(0, Math.min(16383, Math.round((clamped + 1) * 8191.5)));
                b.midiOutput.send([statusByte, bend14 & 0x7F, (bend14 >> 7) & 0x7F]);
            }
        },
        onModWheel: (norm) => {
            const b = bridge();
            if (!b) { return; }
            const clamped = Math.max(0, Math.min(1, norm));
            if (b.parameterCache) { b.parameterCache.mod_wheel = clamped; }
            if (b.midiOutput && typeof b.midiOutput.send === 'function') {
                const statusByte = 0xB0 | ((b.midiChannel || 1) - 1);
                b.midiOutput.send([statusByte, 1, Math.round(clamped * 127)]);
            }
        },
        config: {
            numOctaves: 3,            // Presenta 3 octavas (1 octava menos, 37 teclas)
            startNote: 48,            // C3
            fixedOctaves: false,      // Layout responsive
            minKeyWidth: 26,          // Tamaño mínimo por tecla garantizado
            maxOctaveShift: 3,        // los botones del chasis llegan a +/-3 octavas
            velocitySource: 'yPosition',
            velocityCurve: 'linear',  // la curva del host se aplica en onNoteOn
            enablePressureDisplay: true,
            enablePitchBendDisplace: true,
            enableIvoryTexture: true,
            enableQwerty: true,
            enableTouch: true,
            enableCollapse: true,
            enableResizeObserver: true,
            enableWheels: true,
            enableChordMemory: false,
            enableAftertouch: false,
            getLedColor: () => (typeof window._resolveKeyLedColor === 'function'
                ? window._resolveKeyLedColor(bridge())
                : 'var(--brand-accent)'),
            getPressureState: readPressureState,
            onCollapseChange: (collapsed) => {
                applyFooterCollapse(footer, collapsed);
                try { localStorage.setItem(KBD_COLLAPSE_KEY, collapsed ? '1' : '0'); } catch { /* ignore storage errors */ }
            },
        },
    });

    window.__kbd = keyboardInstance;
    window.__abdKeyboard = keyboardInstance;
    try {
        if (localStorage.getItem(KBD_COLLAPSE_KEY) === '1') { keyboardInstance.collapse(); }
    } catch { /* ignore storage errors */ }
    syncOctaveShift(keyboardInstance);
}

window.initKeyboardAndWheels = initKeyboardAndWheels;
window._showKeyboardNoteOnLcd = function (midiNote, velocity) {
    const b = bridge();
    if (b && typeof b._showNoteOnLcd === 'function') {
        b._showNoteOnLcd(midiNote, velocity);
    }
};
