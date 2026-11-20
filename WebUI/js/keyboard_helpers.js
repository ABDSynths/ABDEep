/**
 * Helpers del montaje del keybed compartido: bridge, curvas de velocity/presión,
 * botones de octava del chasis y ruedas Pitch/Mod.
 */

export function bridge() {
    return typeof getBridge === 'function' ? getBridge() : null;
}

export function hostVelocityCurve(rawVelocity) {
    let curve = 'normal';
    try {
        curve = localStorage.getItem('abd-eep-velocity-curve') || 'normal';
    } catch (e) { /* almacenamiento bloqueado: curva neutra */ }

    let velocity = rawVelocity;
    if (curve === 'soft') { velocity = rawVelocity * rawVelocity; }
    else if (curve === 'hard') { velocity = Math.sqrt(rawVelocity); }
    else if (curve === 'linear') { velocity = rawVelocity; }
    else if (curve === 'fixed') { velocity = 100 / 127; }
    return Math.max(0.01, Math.min(1.0, velocity));
}

export function readPressureState() {
    const b = bridge();
    let aftertouch = 0.0;
    let modWheel = 0.0;
    let pitchBend = 0.0;

    if (b) {
        if (b.isJuce) {
            if (b._lastVoiceStateRaw) {
                aftertouch = b._lastVoiceStateRaw.aftertouch !== undefined ? b._lastVoiceStateRaw.aftertouch : 0.0;
                modWheel = b._lastVoiceStateRaw.modWheel !== undefined ? b._lastVoiceStateRaw.modWheel : 0.0;
                pitchBend = b._lastVoiceStateRaw.pitchBend !== undefined ? b._lastVoiceStateRaw.pitchBend : 0.0;
            }
        } else if (b.parameterCache) {
            aftertouch = b.parameterCache['aftertouch'] !== undefined ? b.parameterCache['aftertouch'] : 0.0;
            modWheel = b.parameterCache['mod_wheel'] !== undefined ? b.parameterCache['mod_wheel'] : 0.0;
        }
    }

    aftertouch = Math.max(0, Math.min(1, aftertouch));
    modWheel = Math.max(0, Math.min(1, modWheel));
    pitchBend = Math.max(-1, Math.min(1, pitchBend));

    if (typeof window.applyControllerCurve === 'function' && typeof window.getControllerCurve === 'function') {
        aftertouch = window.applyControllerCurve(aftertouch, window.getControllerCurve('aftertouch'));
        modWheel = window.applyControllerCurve(modWheel, window.getControllerCurve('modwheel'));
    }
    if (typeof window.applyBipolarCurve === 'function' && typeof window.getControllerCurve === 'function') {
        pitchBend = window.applyBipolarCurve(pitchBend, window.getControllerCurve('pitchbend'));
    }

    return { aftertouch, modWheel, pitchBend };
}

export function syncOctaveShift(keyboardInstance) {
    const octave = (keyboardInstance && typeof keyboardInstance.getOctave === 'function')
        ? keyboardInstance.getOctave() : 0;
    const semitones = octave * 12;
    window._currentOctaveShift = semitones;

    const up = document.getElementById('oct-up-btn');
    const down = document.getElementById('oct-down-btn');
    if (typeof window._renderOctaveButtons === 'function') {
        window._renderOctaveButtons(up, down, semitones);
    }
    if (typeof window._updateOctaveLcd === 'function') {
        window._updateOctaveLcd(semitones);
    }
}

export function setupWheel(wheelId, isPitch) {
    const slot = document.getElementById(wheelId);
    if (!slot) { return; }
    const wheel = slot.querySelector('.wheel');
    if (!wheel) { return; }
    let isMoving = false;

    const updateWheel = (clientY) => {
        const rect = slot.getBoundingClientRect();
        let pct = 1.0 - (clientY - rect.top) / rect.height;
        pct = Math.max(0, Math.min(1, pct));

        const wheelHeight = 40;
        const pos = (1.0 - pct) * (rect.height - wheelHeight);
        wheel.style.bottom = (rect.height - wheelHeight - pos) + 'px';

        const b = bridge();
        if (b && b.midiOutput) {
            const statusByte = (isPitch ? 0xE0 : 0xB0) | (b.midiChannel - 1);
            if (isPitch) {
                const bendVal = Math.round(pct * 16383);
                b.midiOutput.send([statusByte, bendVal & 0x7F, (bendVal >> 7) & 0x7F]);
            } else {
                b.midiOutput.send([statusByte, 1, Math.round(pct * 127)]);
            }
        }
    };

    const rectCenterY = (el) => {
        const r = el.getBoundingClientRect();
        return r.top + (r.height / 2);
    };

    slot.addEventListener('pointerdown', (e) => {
        isMoving = true;
        slot.setPointerCapture(e.pointerId);
        updateWheel(e.clientY);
    });

    slot.addEventListener('pointermove', (e) => {
        if (isMoving) { updateWheel(e.clientY); }
    });

    slot.addEventListener('pointerup', () => {
        isMoving = false;
        if (isPitch) {
            updateWheel(rectCenterY(slot));
        }
    });
}
