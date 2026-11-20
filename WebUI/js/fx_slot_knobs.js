/**
 * @component fx-slot-knobs
 * @purpose Orquestacion DOM y enlace de gestos de los mandos por hueco de efectos.
 * @classification UI Component Submodule
 * @depends fx_slot_knobs_table.js, fx_slot_knobs_render.js
 *
 * OJO CON EL PUNTERO. El CSS ya lo centra con `left: calc(50% - 1px)`: aqui solo `rotate`.
 */

(function () {
    'use strict';

    /** Cuanto hay que arrastrar para recorrer la carrera entera. */
    const Px_PARA_CARRERA_COMPLETA = 150;

    function api() {
        return window._fxSlotTableApi;
    }

    /** Repinta los cuatro huecos. */
    function renderFxSlotKnobs() {
        const t = api();
        for (const hueco of t.HUECOS) {
            const area = document.getElementById('fx' + hueco + '-knobs');

            if (area) {area.innerHTML = window._fxRejillaHTML(hueco);}
        }

        enlazaMandos();
    }
    window.renderFxSlotKnobs = renderFxSlotKnobs;

    /** Mueve solo el puntero. Sin repintar, para no cortar el arrastre. */
    function posicionDe(hueco, mando, valor) {
        const unidad = document.querySelector(
            '[data-param="' + api().idParametro(hueco, mando) + '"]');

        if (!unidad) {return;}

        const puntero = unidad.querySelector('.knob-pointer');

        if (puntero) {puntero.style.transform = 'rotate(' + ((valor * 270) - 135) + 'deg)';}
    }

    function enlazaMandos() {
        const t = api();
        for (const hueco of t.HUECOS) {
            const area = document.getElementById('fx' + hueco + '-knobs');

            if (!area) {continue;}

            const fila = t.filaDelHueco(hueco);

            area.querySelectorAll('.knob-ring').forEach((anillo) => {
                const unidad = anillo.closest('.fx-slot-knob');

                if (!unidad) {return;}

                const mando = parseInt(unidad.getAttribute('data-mando'), 10);

                // Cinturon y tirantes: solo los mandos conectables pueden escribir bytes.
                if (!fila || fila.conectables.indexOf(mando) < 0) {return;}

                let arrastrando = false;
                let yAnterior = 0;
                let valorEnCurso = 0.5;

                const paramId = t.idParametro(hueco, mando);
                const lblEl = typeof unidad.querySelector === 'function' ? unidad.querySelector('.label') : null;
                const labelText = lblEl && lblEl.textContent ? lblEl.textContent.trim() : paramId;
                const fxNombre = typeof t.nombreDelHueco === 'function' ? t.nombreDelHueco(hueco) : '';
                const fxCat = 'FX ' + hueco + (fxNombre ? ' · ' + fxNombre.toUpperCase() : '');

                const valorActual = () => (typeof window._readFxParamValue === 'function'
                    ? window._readFxParamValue(paramId, t.BYTE_PARAM1[hueco] + mando - 1, 0.5)
                    : 0.5);

                const escribe = (valor) => {
                    const clamped = Math.max(0.0, Math.min(1.0, valor));
                    valorEnCurso = clamped;
                    posicionDe(hueco, mando, clamped);

                    if (typeof getBridge === 'function') {
                        const bridge = getBridge();

                        if (bridge) {bridge.setParameter(paramId, clamped);}
                    }
                    if (typeof window.updateParameterLcdReadout === 'function') {
                        window.updateParameterLcdReadout(paramId, clamped, labelText, fxCat);
                    }
                };

                const alMover = (e) => {
                    if (!arrastrando) {return;}

                    const deltaY = yAnterior - e.clientY;
                    yAnterior = e.clientY;
                    const factor = e.shiftKey ? 0.2 : 1.0;
                    const valor = Math.max(0.0, Math.min(1.0,
                        valorEnCurso + ((deltaY / Px_PARA_CARRERA_COMPLETA) * factor)));

                    escribe(valor);
                };

                const alSoltar = () => {
                    if (arrastrando) {
                        arrastrando = false;
                        if (typeof getBridge === 'function' && getBridge() && typeof getBridge().endGesture === 'function') {
                            getBridge().endGesture(paramId);
                        }
                    }
                    window.removeEventListener('mousemove', alMover);
                    window.removeEventListener('mouseup', alSoltar);
                };

                anillo.addEventListener('mousedown', (e) => {
                    arrastrando = true;
                    yAnterior = e.clientY;
                    valorEnCurso = valorActual();
                    if (typeof getBridge === 'function' && getBridge() && typeof getBridge().beginGesture === 'function') {
                        getBridge().beginGesture(paramId);
                    }

                    e.preventDefault();
                    e.stopPropagation();

                    window.addEventListener('mousemove', alMover);
                    window.addEventListener('mouseup', alSoltar);
                });

                anillo.addEventListener('wheel', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const step = e.shiftKey ? (1.0 / 255.0) : (4.0 / 255.0);
                    const dir = e.deltaY < 0 ? 1 : -1;
                    const b = typeof getBridge === 'function' ? getBridge() : null;
                    if (b && typeof b.beginGesture === 'function') {b.beginGesture(paramId);}
                    escribe(valorActual() + dir * step);
                    if (b && typeof b.endGesture === 'function') {b.endGesture(paramId);}
                }, { passive: false });

                anillo.addEventListener('dblclick', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const defVal = typeof window.getDefaultParamValue === 'function'
                        ? window.getDefaultParamValue(paramId)
                        : 0.5;
                    const b = typeof getBridge === 'function' ? getBridge() : null;
                    if (b && typeof b.beginGesture === 'function') {b.beginGesture(paramId);}
                    escribe(defVal);
                    if (b && typeof b.endGesture === 'function') {b.endGesture(paramId);}
                });
            });
        }
    }

    /**
        Recupera las posiciones desde el puente SIN repintar, para no cortar
        un arrastre en curso cuando el cambio viene del host o de un preset.
    */
    function syncFxSlotKnobPositions() {
        if (typeof window._readFxParamValue !== 'function') {return;}

        const t = api();
        for (const hueco of t.HUECOS) {
            const fila = t.filaDelHueco(hueco);

            for (const mando of (fila ? fila.conectables : [])) {
                posicionDe(hueco, mando,
                    window._readFxParamValue(t.idParametro(hueco, mando), t.BYTE_PARAM1[hueco] + mando - 1, 0.5));
            }
        }
    }
    window.syncFxSlotKnobPositions = syncFxSlotKnobPositions;
})();
