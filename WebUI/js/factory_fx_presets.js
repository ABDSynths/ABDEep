/**
 * @purpose Runtime loader for factory FX presets from external JSON SSOT.
 * Source of truth: WebUI/data/factory_fx_presets.json.
 */
(function () {
    const Logger = globalThis.Logger || console;

    if (!Array.isArray(window.FACTORY_FX_PRESETS)) {
        window.FACTORY_FX_PRESETS = [];
    }

    if (typeof fetch !== 'function') {
        window.FACTORY_FX_PRESETS_READY = Promise.resolve(window.FACTORY_FX_PRESETS);
        return;
    }

    window.FACTORY_FX_PRESETS_READY = fetch('data/factory_fx_presets.json')
        .then((res) => {
            if (!res.ok) {
                throw new Error('HTTP ' + res.status);
            }
            return res.json();
        })
        .then((data) => {
            if (Array.isArray(data)) {
                window.FACTORY_FX_PRESETS = data;
                if (typeof window._renderFxPresetList === 'function') {
                    window._renderFxPresetList();
                }
                if (typeof window.syncFxPresetDropdowns === 'function') {
                    window.syncFxPresetDropdowns();
                }
            }
            return window.FACTORY_FX_PRESETS;
        })
        .catch((err) => {
            Logger.warn('[FX Presets] Could not load data/factory_fx_presets.json:', err);
            return window.FACTORY_FX_PRESETS;
        });
})();
