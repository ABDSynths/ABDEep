/**
 * @purpose Chord Memory and Poly Chord control bindings — extracted from panel_controls_arp_seq_mod.js.
 * Carga secuencial vía script tags.
 */

function _bindExclusiveChordToggle(elId, onParam, offParam) {
    const box = document.getElementById(elId);
    if (!box) { return; }
    const isEnabled = getBridge() && getBridge().parameterCache[onParam] > 0.5;
    box.classList.toggle('active', isEnabled);
    box.addEventListener('click', () => {
        const bridge = getBridge();
        if (!bridge) { return; }
        const nextVal = box.classList.contains('active') ? 0.0 : 1.0;
        bridge.setParameter(onParam, nextVal);
        bridge.handleParameterChangeFromBackend(onParam, nextVal);
        if (nextVal > 0.5) {
            bridge.setParameter(offParam, 0.0);
            bridge.handleParameterChangeFromBackend(offParam, 0.0);
        }
    });
}

function _bindActionBtn(elId, handler) {
    const btn = document.getElementById(elId);
    if (btn) { btn.addEventListener('click', handler); }
}

window.bindPanelChordControls = function(container, state, titleEl) {
    titleEl.innerText = 'Chord Memory';
    container.innerHTML = window.PANEL_TEMPLATES.CHORD();

    if (getBridge()) { getBridge().requestMidiDump('chord'); }
    _bindExclusiveChordToggle('panel-chord-enable-box', 'chord_enable', 'poly_chord_enable');

    _bindActionBtn('panel-chord-load-btn', () => {
        if (getBridge()) { getBridge().requestMidiDump('chord'); }
    });
    _bindActionBtn('panel-chord-send-btn', () => {
        if (getBridge()) { getBridge().sendWebMidiParameter('chord_enable', getBridge().parameterCache['chord_enable'] || 0.0); }
    });

    window.bindPanelChordAndPolyCommon(container);
};

window.bindPanelPolyChordControls = function(container, state, titleEl) {
    titleEl.innerText = 'Poly Chord';
    container.innerHTML = window.PANEL_TEMPLATES.POLY_CHORD();

    if (typeof window._initPolyChordNotes === 'function') { window._initPolyChordNotes(); }
    if (getBridge()) { getBridge().requestMidiDump('polychord'); }
    _bindExclusiveChordToggle('panel-poly-chord-enable-box', 'poly_chord_enable', 'chord_enable');

    let selectedKeyIdx = 0;
    const noteNames = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    const chordTypeNames = ['Memory', 'Major', 'Minor', 'Maj7', 'Min7', 'Dom7', 'Sus4', 'Pwr'];

    function _updatePolyAssignUI() {
        const bridge = getBridge();
        const polyMap = bridge ? bridge.parameterCache['poly_chord_map'] : null;
        if (!polyMap) { return; }

        const keyLabel = document.getElementById('poly-selected-key-label');
        if (keyLabel) { keyLabel.textContent = noteNames[selectedKeyIdx]; }

        container.querySelectorAll('.poly-key-select-row').forEach((row) => {
            row.classList.toggle('active', parseInt(row.getAttribute('data-keyidx'), 10) === selectedKeyIdx);
        });
        const currentChord = polyMap[selectedKeyIdx] || { rootKey: 0, chordType: 1 };
        container.querySelectorAll('.poly-root-row').forEach((row) => {
            row.classList.toggle('active', parseInt(row.getAttribute('data-val'), 10) === currentChord.rootKey);
        });
        container.querySelectorAll('.poly-type-row').forEach((row) => {
            row.classList.toggle('active', parseInt(row.getAttribute('data-val'), 10) === currentChord.chordType);
        });

        const summaryEl = document.getElementById('poly-mapping-summary');
        if (summaryEl) {
            let html = '';
            for (let i = 0; i < 12; i++) {
                const a = polyMap[i] || { rootKey: i, chordType: 1 };
                html += '<div class="poly-chord-summary-item">' + noteNames[i] + ': ' + (chordTypeNames[a.chordType] || 'Major') + '</div>';
            }
            summaryEl.innerHTML = html;
        }
    }

    container.querySelectorAll('.poly-key-select-row').forEach((row) => {
        row.addEventListener('click', () => {
            selectedKeyIdx = parseInt(row.getAttribute('data-keyidx'), 10);
            _updatePolyAssignUI();
        });
    });

    function bindPolyField(selector, field) {
        container.querySelectorAll(selector).forEach((row) => {
            row.addEventListener('click', () => {
                const bridge = getBridge();
                const polyMap = bridge ? bridge.parameterCache['poly_chord_map'] : null;
                if (!polyMap) { return; }
                if (!polyMap[selectedKeyIdx]) { polyMap[selectedKeyIdx] = { rootKey: 0, chordType: 1 }; }
                polyMap[selectedKeyIdx][field] = parseInt(row.getAttribute('data-val'), 10);
                _updatePolyAssignUI();
            });
        });
    }
    bindPolyField('.poly-root-row', 'rootKey');
    bindPolyField('.poly-type-row', 'chordType');

    _bindActionBtn('panel-polychord-defaults-btn', () => {
        const bridge = getBridge();
        if (!bridge) { return; }
        if (typeof window.POLY_CHORD_DEFAULTS !== 'undefined') {
            bridge.parameterCache['poly_chord_map'] = window.POLY_CHORD_DEFAULTS.map((a) => ({ rootKey: a.rootKey, chordType: a.chordType }));
        }
        _updatePolyAssignUI();
    });
    _bindActionBtn('panel-polychord-load-btn', () => {
        if (getBridge()) { getBridge().requestMidiDump('polychord'); }
    });
    _bindActionBtn('panel-polychord-send-btn', () => {
        if (getBridge()) { getBridge().sendWebMidiParameter('poly_chord_enable', getBridge().parameterCache['poly_chord_enable'] || 0.0); }
    });

    window.bindPanelChordAndPolyCommon(container);
    setTimeout(_updatePolyAssignUI, 100);
};

window.bindPanelChordAndPolyCommon = function(container) {
    function bindLedGroup(selector, paramId) {
        if (getBridge()) {
            const curVal = Math.round((getBridge().parameterCache[paramId] || 0.0) * 11.0);
            const match = container.querySelector(`${selector}[data-val="${curVal}"]`);
            if (match) {
                container.querySelectorAll(selector).forEach((r) => r.classList.remove('active'));
                match.classList.add('active');
            }
        }
        container.querySelectorAll(selector).forEach((row) => {
            row.addEventListener('click', () => {
                container.querySelectorAll(selector).forEach((r) => r.classList.remove('active'));
                row.classList.add('active');
                if (getBridge()) { getBridge().setParameter(paramId, parseInt(row.getAttribute('data-val'), 10) / 11.0); }
            });
        });
    }
    bindLedGroup('.chord-key-led-row', 'chord_key');
    bindLedGroup('.chord-type-led-row', 'chord_type');
};
