// eslint-disable-next-line no-var
var Logger = globalThis.Logger || console;

/**
 * @purpose Chord Memory Engine which captures custom held notes or plays predefined intervals from a root note.
 * @purpose_en Chord Memory Engine.
 */

const CHORD_INTERVALS = {
    0: null,            // Memory
    1: [0, 4, 7],       // Major
    2: [0, 3, 7],       // Minor
    3: [0, 4, 7, 11],   // Major 7th
    4: [0, 3, 7, 10],   // Minor 7th
    5: [0, 4, 7, 10],   // Dom 7th
    6: [0, 5, 7],       // Susp 4th
    7: [0, 7],          // Power Chord
    8: [0, 4, 8],       // Augmented
    9: [0, 3, 6],       // Diminished
    10: [0, 2, 7],      // Sus2
    11: [0, 4, 7, 10],  // 7th
};
window.CHORD_INTERVALS = CHORD_INTERVALS;

function _resolveChordNotes(bridge, chordType, rootNote) {
    const out = [];
    if (chordType === 0) {
        const captured = bridge.parameterCache['chord_notes'];
        if (!captured || captured.length === 0) { return out; }
        const interval = rootNote - captured[0];
        captured.forEach((note) => {
            const shifted = note + interval;
            if (shifted >= 0 && shifted <= 127) { out.push(shifted); }
        });
    } else {
        const intervals = CHORD_INTERVALS[chordType];
        if (!intervals) { return out; }
        intervals.forEach((iv) => {
            const note = rootNote + iv;
            if (note >= 0 && note <= 127) { out.push(note); }
        });
    }
    return out;
}

window._initChordMemory = function() {
    const bridge = getBridge();
    if (!bridge) { return; }
    const defaults = { chord_notes: [], chord_enable: 0.0, chord_key: 0.0, chord_type: 0.0 };
    for (const [k, defVal] of Object.entries(defaults)) {
        if (bridge.parameterCache[k] === undefined) { bridge.parameterCache[k] = defVal; }
    }
};

window._captureChordMemory = function() {
    const bridge = getBridge();
    if (!bridge) { return; }
    // Notas mantenidas: las reporta el keybed COMPARTIDO (notas BASE) y se
    // trasponen con el desplazamiento actual, como hacia el DOM propio.
    const kbd = window.__kbd;
    if (!kbd || typeof kbd.getActiveNotes !== 'function') { return; }
    const octaveShift = window._currentOctaveShift || 0;
    const notes = kbd.getActiveNotes().map((midiNote) => midiNote + octaveShift);
    if (notes.length === 0) { return; }

    bridge.parameterCache['chord_notes'] = notes;
    Logger.log('[ChordMemory] Captured chord:', notes.join(', '));

    const lcdText = document.getElementById('lcd-text');
    if (lcdText) {
        const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
        const noteNames = notes.map((n) => names[n % 12] + Math.floor((n / 12) - 1));
        lcdText.innerHTML = '<span class="lcd-label">CHORD MEMORY</span><br><strong>CAPTURED</strong><br>'
            + '<span style="font-size:14px; color:var(--accent-green);">' + noteNames.join(' ') + '</span>';
        if (typeof window.setLcdParamDisplayTimer === 'function') { window.setLcdParamDisplayTimer(lcdText); }
    }
};

window._playChordMemory = function(rootNote, velocity) {
    const bridge = getBridge();
    if (!bridge || !bridge._isSimulatorMode()) { return false; } // controlador: el chord lo ejecuta el hardware
    if ((bridge.parameterCache['chord_enable'] || 0.0) < 0.5) { return false; }

    const chordType = Math.min(11, Math.max(0, Math.round((bridge.parameterCache['chord_type'] || 0.0) * 11)));
    if (!bridge._chordActiveNotes) { bridge._chordActiveNotes = []; }

    const notesToPlay = _resolveChordNotes(bridge, chordType, rootNote);
    if (notesToPlay.length === 0) { return false; }

    const typeNames = ['', 'Major', 'Minor', 'Major 7th', 'Minor 7th', 'Dom 7th', 'Susp 4th', 'Power', 'Augmented', 'Diminished', 'Sus2', '7th'];
    Logger.log('[ChordMemory] Playing', chordType === 0 ? 'Memory' : (typeNames[chordType] || 'Chord'), 'at root', rootNote, ':', notesToPlay.join(','));
    notesToPlay.forEach((note) => {
        bridge._chordActiveNotes.push(note);
        bridge.pianoNoteOn(note, velocity);
    });
    return true;
};

window._stopChordMemory = function(rootNote) {
    const bridge = getBridge();
    if (!bridge || !bridge._chordActiveNotes || !bridge._isSimulatorMode()) { return; }
    if ((bridge.parameterCache['chord_enable'] || 0.0) < 0.5) { return; }

    const chordType = Math.min(11, Math.max(0, Math.round((bridge.parameterCache['chord_type'] || 0.0) * 11)));
    _resolveChordNotes(bridge, chordType, rootNote).forEach((note) => {
        const idx = bridge._chordActiveNotes.indexOf(note);
        if (idx >= 0) {
            bridge._chordActiveNotes.splice(idx, 1);
            bridge.pianoNoteOff(note);
        }
    });
};

/**
 * Detect chord quality from an array of active MIDI note numbers.
 * Assumes root position (lowest note = root). Returns null if <2 notes or no match.
 */
const NOTE_NAMES_SHORT = window.NOTE_NAMES_SHORT || ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
window._detectChordFromNotes = function(notes) {
    if (!Array.isArray(notes) || notes.length < 2) { return null; }
    const sorted = notes.slice().sort((a, b) => a - b);
    const root = sorted[0];
    const rootClass = root % 12;
    const seen = {};
    const intervals = [];
    sorted.forEach((n) => {
        const iv = (n % 12 - rootClass + 12) % 12;
        if (!seen[iv]) { seen[iv] = true; intervals.push(iv); }
    });
    intervals.sort((a, b) => a - b);

    let bestMatch = null;
    let bestDiff = 99;
    for (const t in CHORD_INTERVALS) {
        const chordIvs = CHORD_INTERVALS[t];
        if (!chordIvs) { continue; }
        let contained = true;
        for (let i = 0; i < intervals.length; i++) {
            if (chordIvs.indexOf(intervals[i]) === -1) { contained = false; break; }
        }
        if (!contained) { continue; }
        const diff = chordIvs.length - intervals.length;
        if (diff < 0) { continue; }
        if (diff === 0) {
            return { type: parseInt(t, 10), root, rootName: NOTE_NAMES_SHORT[rootClass], typeName: (window.CHORD_TYPE_NAMES || [])[t] };
        }
        if (diff < bestDiff) {
            bestDiff = diff;
            bestMatch = { type: parseInt(t, 10), root, rootName: NOTE_NAMES_SHORT[rootClass], typeName: (window.CHORD_TYPE_NAMES || [])[t] };
        }
    }
    return bestMatch;
};
