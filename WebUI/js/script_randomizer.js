// eslint-disable-next-line no-var
var Logger = globalThis.Logger || console;

/**
 * @purpose Generates musical random presets within safe bounds for the synthesizer.
 * @purpose_en Musical random patch generator.
 * Facade over script_randomizer_data.js and script_randomizer_ranges.js (B9d).
 */

import { PATCH_NAME_DICTIONARIES, generateMusicalPatchName } from './script_randomizer_data.js';
import { MUSICAL_FX_TYPES, pickFx, buildMusicalRanges } from './script_randomizer_ranges.js';

document.addEventListener('DOMContentLoaded', () => {
    const randBtn = document.getElementById('random-preset-btn');
    if (!randBtn) { return; }

    randBtn.addEventListener('click', () => {
        Logger.log('[RandomGenerator] Generando patch aleatorio musical...');

        const archetypeSelect = document.getElementById('random-archetype-select');
        const selectedValue = archetypeSelect ? archetypeSelect.value : 'any';
        const archetypes = ['pad', 'lead', 'bass', 'brass', 'keys'];
        const type = (selectedValue && archetypes.includes(selectedValue))
            ? selectedValue
            : archetypes[Math.floor(Math.random() * archetypes.length)];

        const musicalRanges = buildMusicalRanges(type);

        // MODULATION MATRIX: Máximo 2 ruteos moderados para mantener estabilidad musical
        const maxModSlots = (window.appMode === 'advanced') ? 32 : 8;
        for (let s = 1; s <= maxModSlots; s++) {
            const active = s <= 2 && Math.random() > 0.5;
            musicalRanges['mod_matrix_slot' + s + '_src'] = active ? 2 / 22.0 : 0.0;
            musicalRanges['mod_matrix_slot' + s + '_dest'] = active ? 17 / 129.0 : 0.0;
            musicalRanges['mod_matrix_slot' + s + '_depth'] = active ? 0.5 + Math.random() * 0.25 : 0.5;
        }

        const bridge = getBridge();
        if (bridge) {
            for (const paramId in musicalRanges) {
                bridge.setParameter(paramId, musicalRanges[paramId]);
                bridge.handleParameterChangeFromBackend(paramId, musicalRanges[paramId]);
            }
        }

        const patchName = generateMusicalPatchName(type);
        const bankLabel = 'RND: ' + type.toUpperCase();

        window.currentActivePatchIndex = -1;
        window.currentActivePatchName = patchName;
        window._currentPatchBankLabel = bankLabel;

        if (bridge && bridge.parameterCache) {
            bridge.parameterCache['patch_name'] = patchName;
        }
        if (window.deepmindState) {
            window.deepmindState.patch_name = patchName;
        }

        window._twText = patchName;
        window._twBank = bankLabel;
        Logger.log(`[RandomGenerator] Patch generado: "${patchName}" (${bankLabel})`);
    });
});

if (typeof window !== 'undefined') {
    window.generateMusicalPatchName = generateMusicalPatchName;
    window.PATCH_NAME_DICTIONARIES = PATCH_NAME_DICTIONARIES;
}

export { PATCH_NAME_DICTIONARIES, generateMusicalPatchName, MUSICAL_FX_TYPES, pickFx, buildMusicalRanges };

