/**
 * @component fx-modal-templates
 * @purpose HTML Templates and Options for Effects Engine Rack modal
 * @classification UI Component Submodule
 */
(function() {
    function getCurrentMode() {
        if (typeof window !== 'undefined' && window.wasmBridge && typeof window.wasmBridge.getMode === 'function') {
            return window.wasmBridge.getMode();
        }
        return 'abyssmind_pro';
    }

    function getFxGroupsForCurrentMode() {
        const mode = getCurrentMode();
        let standardFxCount = 35;
        let advancedFxCount = 21;
        if (typeof window !== 'undefined' && window.ModelCapabilities && typeof window.ModelCapabilities.getCapabilitiesForMode === 'function') {
            const caps = window.ModelCapabilities.getCapabilitiesForMode(mode);
            if (caps) {
                standardFxCount = caps.standardFxCount;
                advancedFxCount = caps.advancedFxCount;
            }
        }
        const groups = [
            { label: '--- STANDARD DM12 FX ---', upTo: standardFxCount }
        ];
        if (advancedFxCount > 0) {
            groups.push({ label: '--- ADVANCED PRO FX ---', upTo: Number.MAX_SAFE_INTEGER });
        }
        return groups;
    }

    /**
     * Los efectos del contrato ORDENADOS POR ID.
     *
     * El array `effects` del contrato va AGRUPADO POR FAMILIA y NO ordenado por
     * id (acaba en 55, 39, 16, 19, 43, 49, 54, 56). Usarlo tal cual daria un
     * desplegable de aspecto ordenado con el `value` equivocado en cada opcion,
     * que es un fallo PEOR que el que se arregla, porque no se ve. Se ordena.
     */
    function fxEffectsById() {
        const contract = (typeof window !== 'undefined' && window.FxEffectsContract) || null;

        if (!contract || !Array.isArray(contract.effects))
            {return [];}

        return contract.effects.slice().sort((a, b) => a.id - b.id);
    }

    let _lastCachedMode = null;
    let _optionsCache = null;

    /** El HTML de las `<option>` del desplegable, en los dos bloques de antes. */
    function fxTypeOptionsHtml() {
        const mode = getCurrentMode();
        if (_optionsCache !== null && _lastCachedMode === mode) {
            return _optionsCache;
        }

        const effects = fxEffectsById();

        if (effects.length === 0) {
            // Sin contrato se avisa y se deja solo Bypass, que es un fallo ruidoso.
            // Poner aqui una lista escrita a mano seria volver a tener dos
            // verdades, que es el problema que se acaba de arreglar.
            console.warn('[fx-modal] falta window.FxEffectsContract: el desplegable de efectos sale incompleto');
            _optionsCache = '<option value="0">Bypass</option>';
            _lastCachedMode = mode;
            return _optionsCache;
        }

        let html = '';
        let from = -1;
        const groups = getFxGroupsForCurrentMode();

        for (const group of groups) {
            const inGroup = effects.filter((effect) => effect.id > from && effect.id <= group.upTo);

            from = group.upTo;

            if (inGroup.length === 0)
                {continue;}

            html += `<optgroup label="${group.label}">`;

            for (const effect of inGroup)
                {html += `<option value="${effect.id}">${effect.name}</option>`;}

            html += '</optgroup>';
        }

        _optionsCache = html;
        _lastCachedMode = mode;
        return _optionsCache;
    }

    function refreshFxTypeOptions() {
        _optionsCache = null;
        _lastCachedMode = null;
        const html = fxTypeOptionsHtml();
        if (typeof document !== 'undefined' && document.querySelectorAll) {
            const selects = document.querySelectorAll('.fx-type-select');
            for (const sel of selects) {
                const currentVal = sel.value;
                sel.innerHTML = html;
                sel.value = currentVal;
            }
        }
        const count = (html.match(/<option\b/g) || []).length;
        return {
            efectos: count,
            modelo: getCurrentMode()
        };
    }

    if (typeof window !== 'undefined') {
        window.refreshFxTypeOptions = refreshFxTypeOptions;
    }
    if (typeof globalThis !== 'undefined') {
        globalThis.refreshFxTypeOptions = refreshFxTypeOptions;
    }

    let _labelsCache = null;

    /** `id -> nombre`, para las etiquetas cortas del rack. */
    function fxTypeLabels() {
        if (_labelsCache !== null)
            {return _labelsCache;}

        const labels = {};

        for (const effect of fxEffectsById())
            {labels[effect.id] = effect.name;}

        _labelsCache = labels;

        return _labelsCache;
    }

    let _templateCache = null;

    /** Monta el HTML del rack de forma perezosa desde fx_modal_templates_html.js. */
    function fxModalTemplate() {
        if (_templateCache === null && typeof window !== 'undefined' && typeof window._buildFxModalTemplate === 'function')
            {_templateCache = window._buildFxModalTemplate();}

        return _templateCache || '';
    }

    // Los tres se exponen como `get` y no como valor para que los consumidores
    // (`fx-modal.js`, `fx_modal_presets.js`) no cambien ni una linea: leen
    // `window.FX_TYPE_LABELS` y pintan `window.FX_MODAL_TEMPLATE` en el momento
    // de renderizar, que es cuando el contrato ya esta disponible.
    Object.defineProperty(window, 'FX_TYPE_OPTIONS', {
        get: fxTypeOptionsHtml,
        configurable: true
    });

    Object.defineProperty(window, 'FX_TYPE_LABELS', {
        get: fxTypeLabels,
        configurable: true
    });

    Object.defineProperty(window, 'FX_MODAL_TEMPLATE', {
        get: fxModalTemplate,
        configurable: true
    });
})();
