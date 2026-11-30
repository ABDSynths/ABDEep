/**
 * @component fx-slot-knobs-render
 * @purpose Render HTML de mandos conectables, cola no conectable y rejilla por hueco FX.
 * @classification UI Component Submodule
 * @depends fx_slot_knobs_table.js (window._fxSlotTableApi)
 */

(function () {
    'use strict';

    function api() {
        return window._fxSlotTableApi;
    }

    function knobHTML(hueco, mando, valor, labelParam) {
        const angulo = (valor * 270) - 135;
        const titulo = labelParam ? ('P' + mando + ': ' + labelParam) : ('P' + mando);

        return (
            '<div class="ctrl-unit fx-slot-knob"'
            + ' data-param="' + api().idParametro(hueco, mando) + '"'
            + ' data-hueco="' + hueco + '"'
            + ' data-mando="' + mando + '"'
            + ' title="' + titulo + '"'
            + ' style="display:flex;flex-direction:column;align-items:center;gap:2px;width:100%">'
            +   '<div class="knob-ring" style="--knob-size:26px;flex:none">'
            +     '<div class="knob-pointer" style="transform:rotate(' + angulo + 'deg)"></div>'
            +   '</div>'
            +   '<span class="fx-slot-knob-label" style="font-size:6px;line-height:1;color:var(--text-faint);'
            +     'font-family:\'Share Tech Mono\',monospace">P' + mando + '</span>'
            + '</div>'
        );
    }

    /**
        La cola NO conectable de un hueco: los bytes del registro que este tipo
        de efecto no lee. Sin `data-param`, sin `.knob-ring`, sin arrastre ni puntero.
    */
    function noConectableHTML(hueco, conectables, noConectables) {
        if (noConectables === 0) {return '';}

        const primero = conectables + 1;
        const ultimo = api().MANDOS_POR_HUECO;
        const rango = primero === ultimo ? 'P' + primero : 'P' + primero + '..P' + ultimo;

        return (
            '<div class="fx-slot-knob-nc" data-hueco="' + hueco + '"'
            + ' data-no-conectables="' + primero + '..' + ultimo + '"'
            + ' aria-disabled="true"'
            + ' style="display:flex;align-items:center;justify-content:center;gap:3px;'
            + 'width:100%;padding:2px 0;opacity:0.55;cursor:not-allowed;'
            + 'border-top:1px dashed var(--border-dim);'
            + 'font-size:6px;line-height:1;color:var(--text-faint);'
            + 'font-family:\'Share Tech Mono\',monospace">'
            +   '<span>no conectables</span>'
            +   '<span style="opacity:0.75">' + rango + '</span>'
            + '</div>'
        );
    }

    /**
        La rejilla de un hueco: los mandos que CONECTA el tipo, y detras la cola
        de los que no. El ancho sale del conteo, y un Bypass (0) no tiene rejilla.
    */
    function rejillaHTML(hueco) {
        const t = api();
        const fila = t.filaDelHueco(hueco);
        const conectables = fila ? fila.conectables : [];
        const columnas = t.columnasDe(conectables.length);
        const lectura = typeof window._readFxParamValue === 'function';

        const typeId = typeof t.idEfectoDelHueco === 'function' ? t.idEfectoDelHueco(hueco) : NaN;
        const paramsList = typeof window.getCanonicalParamsForEffect === 'function' ? window.getCanonicalParamsForEffect(typeId) : null;

        let knobs = '';

        for (const mando of conectables) {
            const valor = lectura
                ? window._readFxParamValue(t.idParametro(hueco, mando), t.BYTE_PARAM1[hueco] + mando - 1, 0.5)
                : 0.5;

            const paramMeta = paramsList && paramsList[mando - 1];
            const labelParam = paramMeta ? paramMeta.label : '';

            knobs += knobHTML(hueco, mando, valor, labelParam);
        }

        const grid = columnas === 0
            ? ''
            : ('<div class="fx-slot-knob-grid" data-hueco="' + hueco + '"'
                + ' data-columnas="' + columnas + '"'
                + ' data-tipo="' + t.nombreDelHueco(hueco) + '"'
                + ' style="display:grid;grid-template-columns:repeat(' + columnas + ',1fr);gap:4px 2px;'
                + 'width:100%;justify-items:center">'
                + knobs
                + '</div>');

        const nc = fila ? fila.noConectables.length : t.MANDOS_POR_HUECO;
        const n = conectables.length;

        const rotulo = (n === 0 ? 'sin mandos' : n + (n === 1 ? ' mando' : ' mandos'))
            + (nc === 0 ? '' : ' · ' + nc + (nc === 1 ? ' no conectable' : ' no conectables'));

        return (
            grid
            + noConectableHTML(hueco, n, nc)
            + '<div class="fx-slot-knob-foot" style="font-size:6px;text-align:center;'
            + 'color:var(--text-faint);margin-top:2px;font-family:\'Share Tech Mono\',monospace">'
            + rotulo
            + '</div>'
        );
    }

    window._fxRejillaHTML = rejillaHTML;
})();
