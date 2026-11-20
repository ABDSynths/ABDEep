/**
 * @purpose Handles parameter bindings, click events, and LCD hover actions for LFO 1/2 and VCA panel views.
 * @purpose_en LFO and VCA control panel bindings.
 */

function _bindPanelLcdHovers(container, panelLabel) {
    function showLcd(pid, name, formatted) {
        const lcd = document.getElementById('lcd-text');
        if (!lcd) { return; }
        lcd.innerHTML = '<span class="lcd-label">' + panelLabel + '</span><br>'
            + '<strong>' + name.toUpperCase() + '</strong><br>'
            + '<span style="font-size:15px;color:var(--accent-pink);">' + formatted + '</span>';
        if (typeof window.setLcdParamDisplayTimer === 'function') { window.setLcdParamDisplayTimer(lcd); }
    }
    const wire = function(sel, labelSel, isPct) {
        container.querySelectorAll(sel).forEach(function(el) {
            el.addEventListener('mouseenter', function() {
                const pid = this.getAttribute('data-param');
                const bridge = getBridge();
                let v = bridge ? bridge.parameterCache[pid] : 0;
                if (v === undefined) {
                    v = pid.endsWith('_depth') ? 1.0 : (pid.endsWith('_sync_div') ? 7 / 19.0 : 0);
                }
                const lbl = labelSel ? this.querySelector(labelSel) : null;
                const name = lbl ? lbl.textContent.trim() : pid;
                const formatted = isPct
                    ? (typeof v === 'number' ? Math.round(v * 100) : 0) + '%'
                    : window.formatParamValue(pid, v);
                showLcd(pid, name, formatted);
            });
        });
    };
    wire('.ctrl-unit[data-param]', '.label', true);
    wire('.toggle-box[data-param]', '.toggle-label', false);
    wire('.shape-led-row[data-param]', '.shape-name', false);
    wire('select[data-param]', null, false);
}

window._updateLfoExtSubpanelVisibility = function(isExt, container, prefix) {
    const sub = document.getElementById('lfo-ext-subpanel');
    if (sub) { sub.style.display = isExt ? 'block' : 'none'; }
    if (!container || !prefix) { return; }
    const rateLabel = container.querySelector('[data-param="' + prefix + 'rate"] .label');
    if (!rateLabel) { return; }
    const cache = getBridge() ? (getBridge().parameterCache || {}) : {};
    const tempoSync = (cache[prefix + 'tempo_sync'] || 0) > 0.5;
    const arpSync = (cache[prefix + 'arp_sync'] || 0) > 0.5;
    rateLabel.innerText = (isExt && tempoSync) ? 'BPM Sync' : (arpSync ? 'Clock Div' : 'Rate');
};

window.bindPanelLfoControls = function(container, state, titleEl) {
    const lfoSelectBtn = document.getElementById('lfo-select-btn');
    if (lfoSelectBtn) {
        const attrUnit = typeof lfoSelectBtn.getAttribute === 'function' ? lfoSelectBtn.getAttribute('data-active-unit') : null;
        if (attrUnit === '1' || attrUnit === '2') {
            state.panelActiveLfo = parseInt(attrUnit, 10);
        } else if (lfoSelectBtn.classList && (lfoSelectBtn.classList.contains('is-lfo1') || lfoSelectBtn.classList.contains('is-lfo2'))) {
            state.panelActiveLfo = lfoSelectBtn.classList.contains('is-lfo2') ? 2 : 1;
        } else {
            state.panelActiveLfo = (lfoSelectBtn.innerText || '').includes('LFO 2') ? 2 : 1;
        }
    }

    titleEl.innerText = `LFO ${state.panelActiveLfo} Editor`;
    const prefix = `lfo${state.panelActiveLfo}_`;
    container.innerHTML = window.PANEL_TEMPLATES.LFO(prefix);

    const cache = getBridge() ? (getBridge().parameterCache || {}) : {};
    window._updateLfoExtSubpanelVisibility((cache[prefix + 'ext_mode'] || 0) > 0.5, container, prefix);

    const divSelect = document.getElementById('lfo-sync-div-select');
    if (divSelect) {
        const divNorm = cache[prefix + 'sync_div'];
        divSelect.value = divNorm !== undefined ? Math.round(divNorm * 19.0) : 7;
        divSelect.addEventListener('change', () => {
            if (getBridge()) { getBridge().setParameter(prefix + 'sync_div', parseInt(divSelect.value, 10) / 19.0); }
        });
    }

    container.querySelectorAll('.shape-led-row[data-shape]').forEach((row) => {
        row.addEventListener('click', () => {
            const shapeVal = parseInt(row.getAttribute('data-shape'), 10);
            const paramId = row.getAttribute('data-param');
            container.querySelectorAll('.shape-led-row[data-shape]').forEach((r) => r.classList.remove('active'));
            row.classList.add('active');
            const p25Box = document.getElementById('lfo-pulse25-box');
            if (p25Box && p25Box.classList.contains('active')) {
                p25Box.classList.remove('active');
                if (getBridge()) { getBridge().setParameter(prefix + 'pulse25', 0.0); }
            }
            if (getBridge()) { getBridge().setParameter(paramId, shapeVal / 6.0); }
        });
    });

    container.querySelectorAll('.lfo-keysync-mode-led-row').forEach((row) => {
        row.addEventListener('click', () => {
            const val = parseInt(row.getAttribute('data-val'), 10);
            const paramId = row.getAttribute('data-param');
            container.querySelectorAll('.lfo-keysync-mode-led-row').forEach((r) => r.classList.remove('active'));
            row.classList.add('active');
            if (getBridge()) { getBridge().setParameter(paramId, val / 2.0); }
        });
    });

    container.querySelectorAll('.toggle-box').forEach((box) => {
        box.addEventListener('click', () => {
            const paramId = box.getAttribute('data-param');
            const active = box.classList.toggle('active');
            if (getBridge()) { getBridge().setParameter(paramId, active ? 1.0 : 0.0); }
            if (paramId === prefix + 'ext_mode' || paramId === prefix + 'tempo_sync' || paramId === prefix + 'arp_sync') {
                const extNow = (getBridge() ? (getBridge().parameterCache[prefix + 'ext_mode'] || 0) : (paramId === prefix + 'ext_mode' ? (active ? 1 : 0) : 0)) > 0.5;
                window._updateLfoExtSubpanelVisibility(extNow, container, prefix);
            }
            if (typeof window.drawPanelGraphic === 'function') { window.drawPanelGraphic(); }
        });
    });

    _bindPanelLcdHovers(container, 'LFO ' + (state.panelActiveLfo || 1) + ' PANEL');
};

window.bindPanelVcaControls = function(container, state, titleEl) {
    titleEl.innerText = 'VCA Editor';
    container.innerHTML = window.PANEL_TEMPLATES.VCA();

    const btnTransparent = document.getElementById('panel-vca-mode-transparent');
    const btnBallsy = document.getElementById('panel-vca-mode-ballsy');
    if (btnTransparent && btnBallsy) {
        btnTransparent.addEventListener('click', () => {
            if (getBridge()) {
                getBridge().setParameter('vca_mode', 0.0);
                getBridge().handleParameterChangeFromBackend('vca_mode', 0.0);
            }
        });
        btnBallsy.addEventListener('click', () => {
            if (getBridge()) {
                getBridge().setParameter('vca_mode', 1.0);
                getBridge().handleParameterChangeFromBackend('vca_mode', 1.0);
            }
        });
    }

    _bindPanelLcdHovers(container, 'VCA PANEL');
};
