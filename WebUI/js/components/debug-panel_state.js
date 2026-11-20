/**
 * @purpose Debug panel: UI rendering helpers for VU meter, controllers, and voice grid.
 * Extracted from debug-panel.js for modularization.
 * @classification UI Component Submodule
 */

/** Set textContent of an element by id */
window.debugSetText = function (id, txt) {
    const el = document.getElementById(id);
    if (el) { el.textContent = txt; }
};

/** Set innerHTML of an element by id */
window.debugSetHtml = function (id, html) {
    const el = document.getElementById(id);
    if (el) { el.innerHTML = html; }
};

/**
 * Render VU meter from smoothed peak level.
 * Updates #vu-fill, #vu-val, #vu-clip.
 * @param {number} pct - smoothed VU level (0-1)
 * @param {number} rawPeak - raw peak level for clip detection
 * @param {object} clipState - { timer: number|null, ref: object for timer ref }
 * @returns {object} updated clipState
 */
window.debugRenderVU = function (pct, rawPeak, clipState) {
    clipState = clipState || {};
    const vuFill = document.getElementById('vu-fill');
    const vuVal = document.getElementById('vu-val');
    const vuClip = document.getElementById('vu-clip');

    if (vuFill) {
        vuFill.style.width = Math.round(pct * 100) + '%';
        vuFill.style.background = pct < 0.001 ? 'var(--text-faint)'
            : pct < 0.06 ? 'var(--accent-green)'
            : pct < 0.5 ? 'var(--accent-yellow)'
            : pct < 0.7 ? 'var(--accent-orange)'
            : 'var(--color-danger)';

        if (rawPeak > 0.9) {
            if (vuClip) { vuClip.style.opacity = '1'; }
            if (clipState.timer) { clearTimeout(clipState.timer); clipState.timer = null; }
        } else if (!clipState.timer) {
            clipState.timer = setTimeout(function () {
                if (vuClip) { vuClip.style.opacity = '0'; }
                clipState.timer = null;
            }, 500);
        }
    }

    if (vuVal) {
        if (pct < 0.0001) {
            vuVal.textContent = '-∞ dB';
        } else {
            const db = 20.0 * Math.log10(pct);
            vuVal.textContent = db.toFixed(1) + ' dB';
            vuVal.style.color = db > -6.0 ? 'var(--accent-orange)' : db > -3.0 ? 'var(--color-danger)' : 'var(--text-secondary)';
        }
    }
    return clipState;
};

/**
 * Render controller bars (pitch bend, mod wheel, aftertouch, sustain pedal).
 * @param {object} ctrl - { ctrlPitchBend, ctrlModWheel, ctrlAftertouch, ctrlSustainPedal }
 */
window.debugRenderControllers = function (ctrl) {
    const pbFill = document.getElementById('ctrl-pitchBend-fill');
    const pbVal = document.getElementById('ctrl-pitchBend-val');
    if (pbFill) {
        const pbPct = Math.max(-1, Math.min(1, ctrl.ctrlPitchBend));
        const pbLeft = pbPct >= 0 ? 50 : 50 + pbPct * 50;
        pbFill.style.left = pbLeft + '%';
        pbFill.style.width = (Math.abs(pbPct) * 50) + '%';
        pbFill.style.background = pbPct >= 0 ? 'var(--accent-green)' : 'var(--accent-pink)';
    }
    if (pbVal) {
        pbVal.textContent = (ctrl.ctrlPitchBend * 2.0).toFixed(2) + 'st';
        pbVal.style.color = ctrl.ctrlPitchBend >= 0 ? 'var(--accent-green)' : 'var(--accent-pink)';
    }

    function renderUnipolarCtrl(prefix, rawVal, threshold, activeColor, textFormatter) {
        const pct = Math.max(0, Math.min(1, rawVal));
        const isActive = rawVal > threshold;
        const fill = document.getElementById(prefix + '-fill');
        const valEl = document.getElementById(prefix + '-val');
        const color = isActive ? activeColor : 'var(--text-faint)';
        if (fill) {
            fill.style.left = '0%';
            fill.style.width = Math.round(pct * 100) + '%';
            fill.style.background = pct > threshold ? activeColor : 'var(--text-faint)';
        }
        if (valEl) {
            valEl.textContent = textFormatter(rawVal, isActive);
            valEl.style.color = color;
        }
    }

    renderUnipolarCtrl('ctrl-modWheel', ctrl.ctrlModWheel, 0.01, 'var(--accent-blue)', (v) => Math.round(v * 100) + '%');
    renderUnipolarCtrl('ctrl-aftertouch', ctrl.ctrlAftertouch, 0.01, 'var(--accent-orange)', (v) => Math.round(v * 100) + '%');
    renderUnipolarCtrl('ctrl-sustainPedal', ctrl.ctrlSustainPedal, 0.5, 'var(--accent-green)', (_, on) => (on ? 'ON' : 'OFF'));
};

/**
 * Build and set the voice grid HTML.
 * @param {Array} voices - array of voice objects
 * @param {number} voiceMode - current voice mode index
 */
window.debugRenderVoiceGrid = function (voices, voiceMode) {
    const grid = document.getElementById('debug-voice-grid');
    if (!grid) { return; }

    if (!voices || voices.length === 0) {
        const modeName = (window.DEBUG_VOICE_MODE_NAMES && window.DEBUG_VOICE_MODE_NAMES[voiceMode]) || 'Poly';
        grid.innerHTML = '<div class="debug-no-stack">' + modeName + ' mode — no voices</div>';
        return;
    }

    function fmtDetune(cents) {
        if (Math.abs(cents) < 0.1) { return '0.0¢'; }
        return (cents >= 0 ? '+' : '') + cents.toFixed(1) + '¢';
    }

    let html = '';
    for (let i = 0; i < voices.length; i++) {
        const v = voices[i];
        if (!v.active) {
            html += '<div class="debug-voice-slot" style="opacity:0.35">'
                + '<div class="debug-voice-header"><span class="debug-voice-idx">V' + v.voiceIndex + '</span>'
                + '<span style="flex:1;font-size:var(--text-2xs);color:var(--text-faint)">inactive</span></div></div>';
            continue;
        }

        const hasMod = v.modOsc1DetuneCents !== undefined
            && (Math.abs(v.modOsc1DetuneCents - v.detuneCents) > 0.5
                || Math.abs(v.modOsc2DetuneCents - v.detuneCents) > 0.5);
        const vcfHz = v.modVcfCutoffHz || 0;
        const vcfLabel = vcfHz >= 1000 ? (vcfHz / 1000).toFixed(1) + 'k' : Math.round(vcfHz) + ' Hz';
        const noteName = typeof window.debugMidiNoteToName === 'function' ? window.debugMidiNoteToName(v.midiNote) : '—';
        const panLabel = v.panOutput < 0.33 ? 'L' : v.panOutput > 0.67 ? 'R' : 'C';
        const panLeft = Math.round(v.panOutput * 100);
        const barW = Math.round(Math.min(1.0, Math.abs(v.detuneCents) / 50.0) * 100);
        const detuneBarStyle = v.detuneCents >= 0
            ? 'margin-left:50%;width:' + barW + '%;background:var(--accent-teal)'
            : 'margin-left:' + (50 - barW) + '%;width:' + barW + '%;background:var(--accent-pink)';

        html += '<div class="debug-voice-slot" style="border-left:3px solid var(--accent-green)">'
            + '<div class="debug-voice-header"><span class="debug-voice-idx" style="color:var(--accent-green)">V' + v.voiceIndex + '</span>'
            + '<span style="font-size:var(--text-2xs);font-weight:700;font-family:\'Share Tech Mono\',monospace;color:var(--text-primary)">' + noteName + '</span>'
            + '<span style="font-size:var(--text-2xs);color:var(--text-dim)">N' + v.midiNote + '</span>'
            + '<span style="font-size:var(--text-2xs);font-weight:600;color:var(--text-faint)">base ' + fmtDetune(v.detuneCents) + '</span>'
            + '<span class="debug-voice-pan" style="color:var(--accent-blue)">' + panLabel + ' ' + panLeft + '%</span>'
            + '<span style="font-size:var(--text-2xs);color:var(--accent-purple);font-weight:600;font-family:\'Share Tech Mono\',monospace">' + vcfLabel + '</span>'
            + '</div>'
            + (hasMod
                ? '<div style="display:flex;gap:6px;font-size:var(--text-2xs);font-family:\'Share Tech Mono\',monospace">'
                + '<span style="color:var(--accent-orange)">OSC1 ' + fmtDetune(v.modOsc1DetuneCents) + '</span>'
                + '<span style="color:var(--accent-yellow)">OSC2 ' + fmtDetune(v.modOsc2DetuneCents) + '</span>'
                + '<span style="margin-left:auto;color:var(--accent-blue)">pan ' + panLabel + ' ' + panLeft + '%</span></div>'
                : '')
            + '<div class="debug-voice-bars">'
            + '<div class="debug-bar-track"><div class="debug-bar-fill" style="' + detuneBarStyle + '"></div><div class="debug-bar-center"></div></div>'
            + '<div class="debug-bar-track debug-bar-track-pan"><div class="debug-bar-fill" style="margin-left:' + panLeft + '%;width:4px;background:var(--accent-blue)"></div></div>'
            + '</div></div>';
    }
    grid.innerHTML = html;
};
