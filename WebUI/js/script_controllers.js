/**
 * @purpose Wheels/pressure/VU telemetry overlay controller — orchestration RAF loop.
 * Wheel overlays → script_controllers_wheels.js
 * LED pulse → script_controllers_leds.js
 * LCD core (LcdQueue, fade timing, lcdFadeUpdate, lcdSafeUpdate) → script_lcd_core.js
 * @lastUpdated 2026-07-25
 */

// Global telemetry loop coordinator
document.addEventListener('DOMContentLoaded', () => {
    const _ctrlEls = {};
    function _getCtrlEl(id) {
        if (!_ctrlEls[id]) { _ctrlEls[id] = document.getElementById(id); }
        return _ctrlEls[id];
    }

    // Typewriter animation state for patch name display
    window._twText = null;
    window._twBank = '';
    let _twStart = 0;
    let _twActive = false;
    const _TW_CHAR_MS = 65;

    // Crossfade state for SEQ step transitions on LCD
    let _seqPrevStep = -1;
    let _seqFadeOldHtml = '';
    let _seqFadeStart = 0;
    let _seqFadeActive = false;

    function _claimCtrlLcd(lcdText, resetOpacity) {
        if (lcdText._ctrlLcdFadeTimer) {
            clearTimeout(lcdText._ctrlLcdFadeTimer);
            lcdText._ctrlLcdFadeTimer = null;
        }
        if (resetOpacity) {
            lcdText.style.removeProperty('transition');
            lcdText.style.opacity = '1';
        }
        if (!lcdText._ctrlLcdRestore) {
            lcdText._ctrlLcdRestore = lcdText.innerHTML;
        }
    }

    function _renderSeqLcd(lcdText, bridge) {
        _claimCtrlLcd(lcdText, false);
        const curStep = bridge.parameterCache['seq_current_step'];
        if (curStep !== _seqPrevStep && _seqPrevStep !== -1) {
            _seqFadeOldHtml = lcdText.innerHTML;
            _seqFadeStart = Date.now();
            _seqFadeActive = true;
        }
        _seqPrevStep = curStep;

        let seqHtml = '';
        if (window._seqDebugMode) {
            if (typeof window._buildSeqDebugLcdHtml === 'function') { seqHtml = window._buildSeqDebugLcdHtml(bridge); }
        } else if (typeof window._buildSeqLcdHtml === 'function') {
            const badge = typeof window._resolveSeqModeBadge === 'function' ? window._resolveSeqModeBadge(bridge) : '';
            seqHtml = window._buildSeqLcdHtml(bridge, badge);
        }

        if (_seqFadeActive) {
            const elapsed = Date.now() - _seqFadeStart;
            const fadeHalf = 0;
            if (elapsed < fadeHalf) {
                lcdText.innerHTML = _seqFadeOldHtml;
                lcdText.style.opacity = String(Math.max(0, 1.0 - (elapsed / fadeHalf)));
                return;
            }
            if (elapsed < fadeHalf * 2) {
                lcdText.innerHTML = seqHtml;
                lcdText.style.opacity = String(Math.min(1, (elapsed - fadeHalf) / fadeHalf));
                return;
            }
            _seqFadeActive = false;
        }
        lcdText.innerHTML = seqHtml;
        lcdText.style.removeProperty('transition');
        lcdText.style.opacity = '1';
    }

    function _updateCtrlOverlay(_timestamp) {
        const bridge = getBridge();
        if (!bridge) {
            requestAnimationFrame(_updateCtrlOverlay);
            return;
        }

        const raw = bridge.isJuce && bridge._lastVoiceStateRaw ? bridge._lastVoiceStateRaw : {};
        let pb = Math.max(-1, Math.min(1, raw.pitchBend !== undefined ? raw.pitchBend : 0.0));
        let mw = Math.max(0, Math.min(1, raw.modWheel !== undefined ? raw.modWheel : 0.0));
        let at = Math.max(0, Math.min(1, raw.aftertouch !== undefined ? raw.aftertouch : 0.0));

        if (typeof window.applyControllerCurve === 'function') {
            at = window.applyControllerCurve(at, window.getControllerCurve('aftertouch'));
            mw = window.applyControllerCurve(mw, window.getControllerCurve('modwheel'));
            if (typeof window.applyBipolarCurve === 'function') {
                pb = window.applyBipolarCurve(pb, window.getControllerCurve('pitchbend'));
            }
        }

        if (typeof window._updateWheelOverlays === 'function') {
            window._updateWheelOverlays(pb, mw, at);
        }

        const rawPeak = raw.peakLevel !== undefined ? raw.peakLevel : 0.0;
        const peakLevel = typeof window._updateVuMeter === 'function' ? window._updateVuMeter(rawPeak) : 0.0;

        // ── LCD Telemetry ──
        const lcdText = _getCtrlEl('lcd-text');
        if (lcdText) {
            const queueMsg = window.LcdQueue.getActive();
            if (queueMsg && queueMsg.priority < 2 && !lcdText._lcdFading) {
                lcdText._ctrlLcdRestore = null;
                lcdText.style.removeProperty('transition');
                lcdText.style.opacity = '1';
                if (lcdText.innerHTML !== queueMsg.content) { lcdText.innerHTML = queueMsg.content; }
            } else {
                const hasWheel = Math.abs(pb) > 0.01 || at > 0.01 || mw > 0.01;
                const isSeqRunning = !hasWheel && (bridge.parameterCache['seq_enable'] || 0) > 0.5
                    && typeof bridge.parameterCache['seq_current_step'] !== 'undefined';
                const hasVu = !hasWheel && !isSeqRunning && peakLevel > 0.001;

                if (hasWheel) {
                    _claimCtrlLcd(lcdText, true);
                    if (typeof window._buildWheelLcdHtml === 'function') { lcdText.innerHTML = window._buildWheelLcdHtml(pb, mw, at); }
                } else if (hasVu) {
                    _claimCtrlLcd(lcdText, true);
                    if (typeof window._buildVuLcdHtml === 'function') { lcdText.innerHTML = window._buildVuLcdHtml(peakLevel); }
                } else if (isSeqRunning) {
                    _renderSeqLcd(lcdText, bridge);
                } else if (lcdText._ctrlLcdRestore) {
                    if (typeof window._handleLcdFadeRestore === 'function') { window._handleLcdFadeRestore(lcdText); }
                } else if (typeof window._buildPatchNameLcdHtml === 'function') {
                    const pnResult = window._buildPatchNameLcdHtml(window._seqDebugMode || false);
                    if (pnResult.type === 'typewriter') {
                        if (!_twActive) { _twActive = true; _twStart = Date.now(); }
                        const chars = Math.min(pnResult.twText.length, Math.max(1, Math.floor((Date.now() - _twStart) / _TW_CHAR_MS)));
                        const isDone = chars >= pnResult.twText.length;
                        if (isDone) {
                            window._twText = null;
                            _twActive = false;
                            window._twBank = '';
                        }
                        const cursor = isDone ? '' : '<span class="lcd-cursor">_</span>';
                        // Fase 3 (§4.1): twText/twBank provienen del nombre del patch (dato externo) → escapar
                        lcdText.innerHTML = '<span class="lcd-text-xl">' + escapeHtml(pnResult.twText.substring(0, chars))
                            + cursor + '</span>' + pnResult.debugBadge + '<br><span class="lcd-text-sub">'
                            + escapeHtml(pnResult.twBank).toUpperCase() + '</span>';
                    } else {
                        lcdText.innerHTML = pnResult.html;
                    }
                }
            }
        }

        if (typeof window._updateLcdGlowPulse === 'function') {
            window._updateLcdGlowPulse(bridge);
        }
        requestAnimationFrame(_updateCtrlOverlay);
    }
    requestAnimationFrame(_updateCtrlOverlay);
});
