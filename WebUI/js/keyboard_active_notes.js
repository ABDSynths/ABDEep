/**
 * @purpose Listens to real-time active notes JSON feeds from the JUCE synth engine to display active keys visual overlays on LCD screen.
 * @purpose_en Active Engine Notes LCD feedback handler.
 */

const ENGINE_NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function _engineMidiNoteToName(midiNote) {
    if (midiNote < 0 || midiNote > 127) { return '—'; }
    return ENGINE_NOTE_NAMES[midiNote % 12] + (Math.floor(midiNote / 12) - 1);
}

function _resolveEngineLedColor() {
    const bridge = getBridge();
    if (!bridge || !bridge.parameterCache) { return 'var(--brand-accent)'; }
    const cache = bridge.parameterCache;
    if (cache['arp_enable'] > 0.5) { return 'var(--kbd-led-arp)'; }
    if (cache['seq_enable'] > 0.5) { return 'var(--kbd-led-seq)'; }
    if (cache['poly_chord_enable'] > 0.5) { return 'var(--kbd-led-polychord)'; }
    if (cache['chord_enable'] > 0.5) { return 'var(--kbd-led-chord)'; }
    return (typeof window._getScopeColors === 'function') ? window._getScopeColors().waveform : 'var(--brand-accent)';
}

function _clearEngineLcd(lcdText) {
    if (lcdText._ctrlLcdRestore) {
        const restoreHtml = lcdText._ctrlLcdRestore;
        lcdText._ctrlLcdRestore = null;
        if (lcdText._ctrlLcdFadeTimer) {
            clearTimeout(lcdText._ctrlLcdFadeTimer);
            lcdText._ctrlLcdFadeTimer = null;
        }
        const rt = window.getLcdFadeTiming();
        if (rt.outR === 0) {
            lcdText.innerHTML = restoreHtml;
            lcdText.style.removeProperty('transition');
            lcdText.style.opacity = '1';
        } else {
            lcdText.style.transition = 'opacity ' + rt.outR + 'ms ease-out';
            lcdText.style.opacity = '0';
            lcdText._ctrlLcdFadeTimer = setTimeout(() => {
                lcdText._ctrlLcdFadeTimer = null;
                if (lcdText._ctrlLcdRestore !== null) { return; }
                lcdText.innerHTML = restoreHtml;
                lcdText.style.transition = 'opacity ' + rt.inR + 'ms ease-in';
                lcdText.style.opacity = '1';
                setTimeout(() => {
                    lcdText.style.removeProperty('transition');
                    lcdText.style.removeProperty('opacity');
                }, rt.cleanupR);
            }, rt.swapR);
        }
    } else if (!lcdText._ctrlLcdFadeTimer) {
        lcdText._ctrlLcdFadeTimer = setTimeout(() => {
            lcdText._ctrlLcdFadeTimer = null;
            if (lcdText._ctrlLcdRestore !== null) { return; }
            const rt = window.getLcdFadeTiming();
            if (rt.outR === 0) {
                lcdText.innerHTML = '';
                lcdText.style.removeProperty('transition');
                lcdText.style.removeProperty('opacity');
            } else {
                lcdText.style.transition = 'opacity ' + rt.outR + 'ms ease-out';
                lcdText.style.opacity = '0';
                setTimeout(() => {
                    if (lcdText.style.opacity === '0') {
                        lcdText.innerHTML = '';
                        lcdText.style.removeProperty('transition');
                        lcdText.style.removeProperty('opacity');
                    }
                }, rt.outR);
            }
        }, 1500);
    }
}

window._handleEngineActiveNotes = function(notesJSON) {
    const lcdText = document.getElementById('lcd-text');
    if (!lcdText) { return; }

    let activeNotes = [];
    // C++ evaluateJavascript pasa el array ya parseado como expresión JS:
    //   window._handleEngineActiveNotes([[60,0.8000]]);
    if (Array.isArray(notesJSON)) {
        activeNotes = notesJSON;
    } else if (typeof notesJSON === 'string') {
        try {
            const raw = JSON.parse(notesJSON);
            if (Array.isArray(raw)) { activeNotes = raw; }
        } catch (e) {}
    }

    // El keybed es el COMPONENTE COMPARTIDO: sus teclas llevan data-note con la
    // nota BASE (sin el desplazamiento de octava), asi que la nota del motor se
    // busca ya trasladada, y el resaltado usa las clases/vars del componente.
    const kbd = window.__kbd;
    const octaveShift = (kbd && typeof kbd.getOctave === 'function') ? kbd.getOctave() * 12 : 0;
    const ledColor = _resolveEngineLedColor();
    document.querySelectorAll('#piano-keyboard [data-note]').forEach((k) => {
        const keyMidi = parseInt(k.getAttribute('data-note'), 10);
        const found = activeNotes.find((nv) => nv[0] === keyMidi + octaveShift);
        if (found) {
            k.style.setProperty('--kbd-velocity', found[1].toFixed(3));
            k.style.setProperty('--kbd-led-color', ledColor);
            k.classList.add('active');
        } else {
            k.style.removeProperty('--kbd-velocity');
            k.style.removeProperty('--kbd-led-color');
            k.classList.remove('active');
        }
    });

    if (activeNotes.length === 0) {
        _clearEngineLcd(lcdText);
        return;
    }

    if (lcdText._ctrlLcdFadeTimer) {
        clearTimeout(lcdText._ctrlLcdFadeTimer);
        lcdText._ctrlLcdFadeTimer = null;
    }
    if (lcdText._ctrlLcdRestore === null || lcdText._ctrlLcdRestore === undefined) {
        const baseHtml = lcdText.innerHTML;
        if (!baseHtml.includes('KEY PLAY') && !baseHtml.includes('CHORD')) {
            lcdText._ctrlLcdRestore = baseHtml;
        }
    }

    const sorted = activeNotes.slice().sort((a, b) => a[0] - b[0]);
    const displayedNames = sorted.slice(0, 4).map((nv) => _engineMidiNoteToName(nv[0]));
    const rawNotes = sorted.map((nv) => nv[0]);
    const suffix = sorted.length > 4 ? ` +${sorted.length - 4}` : '';

    let title = 'KEY PLAY';
    const bridge = getBridge();
    if (bridge) {
        if ((bridge.parameterCache['poly_chord_enable'] || 0) > 0.5) { title = 'POLY CHORD'; }
        else if ((bridge.parameterCache['chord_enable'] || 0) > 0.5) { title = 'CHORD PLAY'; }
    }

    const chordResult = (rawNotes.length >= 2 && typeof window._detectChordFromNotes === 'function')
        ? window._detectChordFromNotes(rawNotes) : null;

    if (chordResult) {
        lcdText.innerHTML = `<span class="lcd-label">${title}</span><br>`
            + `<strong style="font-size:18px; color:var(--brand-accent); letter-spacing:1px;">${chordResult.rootName}${chordResult.typeName}</strong><br>`
            + `<span style="font-size:9px; color:var(--text-dim);">${displayedNames.join(' ')}${suffix}</span>`;
    } else {
        lcdText.innerHTML = `<span class="lcd-label">${title}</span><br>`
            + `<strong style="font-size:13px; color:var(--brand-accent);">${displayedNames.join(' ')}${suffix}</strong><br>`
            + '<span style="font-size:8px; color:var(--text-dim);">ACTIVE ENGINE VOICES</span>';
    }

    const chordCanvas = document.querySelector('.chord-display-canvas') || window._chordDisplayCanvasEl;
    if (chordCanvas && chordCanvas._chordDisplay) {
        chordCanvas._chordDisplay.setActiveNotes(rawNotes.filter((n) => n >= 48 && n <= 72));
        chordCanvas._chordDisplay.setChordLabel(chordResult ? (chordResult.rootName + chordResult.typeName) : '');
    }
};

window.initChordDisplayCanvas = function() {
    let canvas = document.querySelector('.chord-display-canvas');
    if (!canvas) {
        const kbdSection = document.querySelector('.keyboard-section') || document.getElementById('keyboard-section');
        if (kbdSection) {
            canvas = document.createElement('canvas');
            canvas.className = 'chord-display-canvas';
            kbdSection.insertBefore(canvas, kbdSection.querySelector('#piano-keyboard') || kbdSection.firstChild);
        }
    }
    if (!canvas || !window.ChordDisplayCanvas) { return; }
    if (canvas._chordDisplay) { canvas._chordDisplay.resize(); return; }
    window._chordDisplayCanvasEl = canvas;
    canvas._chordDisplay = new window.ChordDisplayCanvas(canvas);
    canvas._chordDisplay.setCallbacks(function(midiNote) {
        const bridge = getBridge();
        if (!bridge) { return; }
        bridge.sendNoteOn(midiNote, 100);
        setTimeout(function() { bridge.sendNoteOff(midiNote); }, 50);
    });
};

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { window.initChordDisplayCanvas(); });
} else {
    window.initChordDisplayCanvas();
}
