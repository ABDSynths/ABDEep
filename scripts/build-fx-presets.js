/**
 * Valida la fuente de verdad externa de presets FX: `WebUI/data/factory_fx_presets.json`.
 * (Los antiguos catálogos JS `WebUI/js/fx_presets_data/*.js` fueron externalizados a JSON;
 * el cargador `WebUI/js/factory_fx_presets.js` carga el JSON directamente en runtime).
 *
 * Uso:
 *   node scripts/build-fx-presets.js --check    # Valida JSON y ausencia de catálogos JS legacy
 *   node scripts/build-fx-presets.js --help     # Muestra ayuda
 */

import fs from 'node:fs';
import path from 'node:path';

const HERE = import.meta.dirname;
const JSON_PATH = path.join(HERE, '..', 'WebUI', 'data', 'factory_fx_presets.json');
const LEGACY_DIR = path.join(HERE, '..', 'WebUI', 'js', 'fx_presets_data');

const CATEGORIES = {
    reverbs: [1, 2, 3, 4, 5, 6, 22, 26, 27, 28, 52, 53],
    delays: [12, 13, 14, 15, 21, 23, 24, 25, 39, 40, 41, 42, 43, 44, 45],
    modulation: [9, 10, 11, 16, 17, 20, 36, 37, 38, 46, 47, 48],
};

const args = process.argv.slice(2).filter((a) => a !== '--check');
if (args.includes('--help') || args.includes('-h')) {
    console.log([
        'Validador solo lectura para WebUI/data/factory_fx_presets.json.',
        '',
        'Uso: node scripts/build-fx-presets.js [--check]',
        '',
        '  --check / (default)  Valida estructura del JSON y ausencia de fx_presets_data/*.js.',
    ].join('\n'));
    process.exit(0);
}
const unknown = args.filter((a) => !a.startsWith('-'));
if (unknown.length > 0) {
    console.error('[fx-presets] Argumento desconocido: ' + unknown.join(', ') + ' (usa --help)');
    process.exit(2);
}

function validatePreset(entry, index) {
    const errors = [];
    if (!entry || typeof entry !== 'object') {
        return ['#' + index + ': no es un objeto'];
    }
    if (typeof entry.name !== 'string' || entry.name.trim().length === 0) {
        errors.push('#' + index + ': name vacío o inválido');
    }
    if (typeof entry.type !== 'number' || Number.isNaN(entry.type) || entry.type < 0 || entry.type > 1) {
        errors.push('#' + index + ': type fuera de [0, 1]');
    }
    if (typeof entry.gain !== 'number' || Number.isNaN(entry.gain) || entry.gain < 0 || entry.gain > 1) {
        errors.push('#' + index + ': gain fuera de [0, 1]');
    }
    if (!Array.isArray(entry.params) || entry.params.length !== 12) {
        errors.push('#' + index + ': params debe tener 12 elementos');
    } else if (entry.params.some((v) => typeof v !== 'number' || Number.isNaN(v) || v < 0 || v > 1)) {
        errors.push('#' + index + ': algún param fuera de [0, 1]');
    }
    if (!Array.isArray(entry.patches) || entry.patches.length === 0 || entry.patches.some((s) => typeof s !== 'string')) {
        errors.push('#' + index + ': patches inválido o vacío');
    }
    return errors;
}

function classify(data) {
    const counts = { reverbs: 0, delays: 0, modulation: 0, advanced: 0 };
    for (const p of data) {
        const typeId = Math.round(p.type * 56);
        if (CATEGORIES.reverbs.includes(typeId)) { counts.reverbs += 1; }
        else if (CATEGORIES.delays.includes(typeId)) { counts.delays += 1; }
        else if (CATEGORIES.modulation.includes(typeId)) { counts.modulation += 1; }
        else { counts.advanced += 1; }
    }
    return counts;
}

function main() {
    if (!fs.existsSync(JSON_PATH)) {
        throw new Error('FUENTE_AUSENTE WebUI/data/factory_fx_presets.json');
    }
    if (fs.existsSync(LEGACY_DIR)) {
        const leftover = fs.readdirSync(LEGACY_DIR).filter((f) => f.endsWith('.js'));
        if (leftover.length > 0) {
            throw new Error('Catálogos JS legacy aún presentes en WebUI/js/fx_presets_data/: ' + leftover.join(', '));
        }
    }

    const data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf8'));
    if (!Array.isArray(data) || data.length === 0) {
        throw new Error('WebUI/data/factory_fx_presets.json debe ser un array no vacío');
    }

    const errors = [];
    data.forEach((entry, idx) => {
        for (const err of validatePreset(entry, idx)) {
            errors.push(err);
        }
    });
    if (errors.length > 0) {
        throw new Error('Errores de validación (' + errors.length + '): ' + errors.slice(0, 5).join('; '));
    }

    const counts = classify(data);
    console.log('[fx-presets] OK — ' + data.length + ' presets válidos en WebUI/data/factory_fx_presets.json '
        + `(reverbs=${counts.reverbs}, delays=${counts.delays}, modulation=${counts.modulation}, advanced=${counts.advanced}).`);
}

try {
    main();
} catch (e) {
    console.error('[ERROR] ' + e.message);
    process.exit(1);
}
