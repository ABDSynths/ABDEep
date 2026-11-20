/**
 * @purpose Binds DOM sliders, LED rows, toggles, and handles hover interactions for details panel controls.
 * @purpose_en Interactive control bindings and state synchronization for panel_edit details.
 * Sub-módulo: panel_controls_binder_sync.js contiene updatePanelFromState().
 */

window.syncDetailPanelControls = function() {
    if (!window.PANEL_TEMPLATES) { return; }
    const container = document.getElementById('panel-dynamic-controls');
    const titleEl = document.getElementById('panel-title');
    if (!container || !titleEl) { return; }

    const PANEL_BINDERS = {
        LFO: 'bindPanelLfoControls', VCA: 'bindPanelVcaControls', ENV: 'bindPanelEnvControls',
        HPF: 'bindPanelHpfControls', VCF: 'bindPanelVcfControls', OSC: 'bindPanelOscControls',
        POLY: 'bindPanelPolyControls', PORTA: 'bindPanelPortaControls', CHORD: 'bindPanelChordControls',
        POLY_CHORD: 'bindPanelPolyChordControls', ARP: 'bindPanelArpControls', SEQ: 'bindPanelSeqControls',
    };
    const state = window.panelEditState || {};
    const currentPanelMode = state.currentPanelMode || 'LFO';

    if (typeof window.updateScreenHeight === 'function') { window.updateScreenHeight(); }
    if (typeof window.updateRealScopeHeight === 'function') { window.updateRealScopeHeight(); }

    const binderName = PANEL_BINDERS[currentPanelMode];
    if (binderName && typeof window[binderName] === 'function') {
        window[binderName](container, state, titleEl);
    }

    function sendGesture(edge, paramId) {
        const bridge = getBridge();
        const fn = edge === 'begin' ? 'beginGesture' : 'endGesture';
        if (paramId && bridge && typeof bridge[fn] === 'function') { bridge[fn](paramId); }
    }

    function initDynamicSliders() {
        container.querySelectorAll('.v-slider').forEach((slider) => {
            const handle = slider.querySelector('.handle');
            if (!handle) { return; }

            let isDragging = false;
            let lastClientY = 0;

            const getParamMeta = () => {
                const ctrlUnit = slider.closest('[data-param]');
                if (!ctrlUnit) { return { paramId: null, labelText: null }; }
                const paramId = ctrlUnit.getAttribute('data-param');
                const lbl = ctrlUnit.querySelector('.label');
                return { paramId, labelText: lbl ? lbl.textContent.trim() : paramId };
            };

            const applyNormalizedValue = (val) => {
                const clamped = Math.max(0.0, Math.min(1.0, val));
                const rect = slider.getBoundingClientRect();
                const totalH = (rect.height > 0 ? rect.height : 100) - 16;
                if (totalH > 0) { handle.style.top = ((1.0 - clamped) * totalH) + 'px'; }

                const { paramId, labelText } = getParamMeta();
                if (paramId && getBridge()) {
                    getBridge().setParameter(paramId, clamped);
                    if (typeof window.drawPanelGraphic === 'function') { window.drawPanelGraphic(); }
                    if (typeof window.updateParameterLcdReadout === 'function') {
                        window.updateParameterLcdReadout(paramId, clamped, labelText, currentPanelMode + ' PANEL');
                    }
                }
            };

            const updateValueFromY = (clientY) => {
                const rect = slider.getBoundingClientRect();
                const totalH = rect.height - 16;
                if (totalH <= 0) { return; }
                const relativeY = Math.max(0, Math.min(clientY - rect.top - 8, totalH));
                applyNormalizedValue(1.0 - (relativeY / totalH));
            };

            const onStart = (clientY, shiftKey) => {
                isDragging = true;
                lastClientY = clientY;
                document.body.style.userSelect = 'none';
                sendGesture('begin', getParamMeta().paramId);
                if (!shiftKey) { updateValueFromY(clientY); }
            };

            const onMove = (clientY, shiftKey) => {
                if (!isDragging) { return; }
                if (shiftKey) {
                    const totalH = Math.max(40, (slider.getBoundingClientRect().height || 100) - 16);
                    const deltaY = lastClientY - clientY;
                    lastClientY = clientY;
                    const { paramId } = getParamMeta();
                    const cur = (paramId && getBridge() && getBridge().parameterCache[paramId] !== undefined)
                        ? getBridge().parameterCache[paramId] : 0.5;
                    applyNormalizedValue(cur + (deltaY / totalH) * 0.2);
                } else {
                    lastClientY = clientY;
                    updateValueFromY(clientY);
                }
            };

            const onEnd = () => {
                if (!isDragging) { return; }
                isDragging = false;
                document.body.style.userSelect = '';
                sendGesture('end', getParamMeta().paramId);
            };

            function onTouchMove(e) { onMove(e.touches[0].clientY, false); }
            function onTouchEnd() {
                onEnd();
                document.removeEventListener('touchmove', onTouchMove);
                document.removeEventListener('touchend', onTouchEnd);
            }
            slider.addEventListener('touchstart', (e) => {
                onStart(e.touches[0].clientY, false);
                document.addEventListener('touchmove', onTouchMove, { passive: true });
                document.addEventListener('touchend', onTouchEnd);
            }, { passive: true });

            function onMouseMove(e) { onMove(e.clientY, e.shiftKey); }
            function onMouseEnd() {
                onEnd();
                document.removeEventListener('mousemove', onMouseMove);
                document.removeEventListener('mouseup', onMouseEnd);
            }
            slider.addEventListener('mousedown', (e) => {
                onStart(e.clientY, e.shiftKey);
                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseEnd);
            });

            slider.addEventListener('wheel', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const { paramId } = getParamMeta();
                if (!paramId || !getBridge()) { return; }
                const cur = getBridge().parameterCache[paramId] !== undefined ? getBridge().parameterCache[paramId] : 0.5;
                const step = (e.shiftKey ? 1.0 : 4.0) / 255.0;
                sendGesture('begin', paramId);
                applyNormalizedValue(cur + (e.deltaY < 0 ? 1 : -1) * step);
                sendGesture('end', paramId);
            }, { passive: false });

            slider.addEventListener('dblclick', (e) => {
                e.preventDefault();
                e.stopPropagation();
                const { paramId } = getParamMeta();
                if (!paramId) { return; }
                const defVal = typeof window.getDefaultParamValue === 'function' ? window.getDefaultParamValue(paramId) : 0.0;
                sendGesture('begin', paramId);
                applyNormalizedValue(defVal);
                sendGesture('end', paramId);
            });
        });
    }

    initDynamicSliders();
    container.querySelectorAll('.toggle-box[data-param], .shape-led-row[data-param]').forEach((el) => {
        el.addEventListener('click', () => {
            const paramId = el.getAttribute('data-param');
            if (!paramId || !getBridge() || typeof window.updateParameterLcdReadout !== 'function') { return; }
            const val = getBridge().parameterCache[paramId];
            if (val !== undefined) {
                const lblEl = el.querySelector('.toggle-label, .shape-name');
                window.updateParameterLcdReadout(paramId, val, lblEl ? lblEl.textContent.trim() : paramId, currentPanelMode + ' PANEL');
            }
        });
    });
    window.updatePanelFromState(container);
};
