/**
 * Contrato de distribucion de WebView2 + BinaryData (ABDEep).
 *
 * Garantiza que el binario Release Standalone/VST3 funcione en cualquier PC
 * de usuario final sin depender del arbol de fuentes del desarrollador:
 *   1. WebView2 enlazado estaticamente (sin WebView2Loader.dll externa).
 *   2. UserDataFolder en userApplicationDataDirectory creado explicitamente,
 *      con color de fondo y barra de estado deshabilitada.
 *   3. PluginEditor_ResourceProvider: __FILE__ restringido a #if JUCE_DEBUG;
 *      Release sirve BinaryData usando resolveEmbeddedAsset / originalFilenames
 *      (nunca .replace('-', '_'), que rompe 54 scripts y colisiona sprites).
 *   4. Bancos de fabrica (.syx): fallback embebido en BinaryData conectado en
 *      PluginProcessor y BridgeActions_File, y __FILE__ bajo #if JUCE_DEBUG.
 *   5. Si WebUI/dist y/o BinaryData1.cpp existen en local, 100% de assets
 *      referenciados en index.html y assets/index.css + bancos existen y
 *      resuelven por originalFilenames sin basenames duplicados.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

function extractBalancedBraceBlock(source, anchor) {
    const startIdx = source.indexOf(anchor);
    if (startIdx < 0) return '';
    const braceIdx = source.indexOf('{', startIdx);
    if (braceIdx < 0) return '';
    let depth = 0;
    for (let i = braceIdx; i < source.length; i++) {
        if (source[i] === '{') depth++;
        else if (source[i] === '}') {
            depth--;
            if (depth === 0) return source.slice(startIdx, i + 1);
        }
    }
    return source.slice(startIdx);
}

function collectFilesRecursive(dir, out = []) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) collectFilesRecursive(full, out);
        else out.push(full);
    }
    return out;
}

describe('contrato de distribucion Zero-JUCE (PluginWrapper + EmbeddedWebUI)', () => {
    it('CMake activa ABDShared::PluginWrapper y abd_add_synth_plugin con WebUI/dist', () => {
        const cmake = read('CMakeLists.txt');
        const dryCmake = read('dry/CMakeLists.txt');
        expect(cmake).toContain('dry/CMakeLists.txt');
        expect(cmake).toContain('ABDEep_EmbeddedWebUI');
        expect(cmake).toContain('ABDShared::PluginWrapper');
        expect(dryCmake).toContain('ABDShared::PluginWrapper');
        expect(dryCmake).toContain('abd_add_synth_plugin(');
        expect(dryCmake).toContain('WEBUI_DIST_DIR "${ABDEEP_ROOT}/WebUI/dist"');
        expect(cmake).not.toContain('NEEDS_WEBVIEW2');
    });

    it('ABDEepPluginEngine y ABDEepPluginAdapter implementan IPluginEngine sin JUCE', () => {
        const header = read('Source/Plugin/ABDEepPluginEngine.h');
        const adapter = read('Source/Plugin/ABDEepPluginAdapter.cpp');
        expect(header).toContain('public IPluginEngine');
        expect(adapter).toContain('createPluginEngine()');
        expect(adapter).toContain('getPluginDescriptor()');
        expect(adapter).not.toContain('tempDirectory');
    });

    it('los bancos de fabrica se sirven desde getEmbeddedWebResources() sin depender de __FILE__', () => {
        const adapterState = read('Source/Plugin/ABDEepPluginAdapter_State.cpp');
        expect(adapterState).toContain('readFactoryBankFile');
        expect(adapterState).toContain('getEmbeddedWebResources()');
        expect(adapterState).not.toContain('__FILE__');
    });

    it('WebUI/dist y BinaryData (cuando existen) resuelven 100% de assets y bancos sin basenames duplicados', () => {
        const distDir = path.join(ROOT, 'WebUI', 'dist');
        const distIndexPath = path.join(distDir, 'index.html');
        if (!fs.existsSync(distIndexPath)) return;

        // 1. Sin basenames duplicados en WebUI/dist (juce_add_binary_data usa basename)
        const allDistFiles = collectFilesRecursive(distDir);
        const basenameMap = new Map();
        for (const f of allDistFiles) {
            const base = path.basename(f).toLowerCase();
            if (!basenameMap.has(base)) basenameMap.set(base, []);
            basenameMap.get(base).push(path.relative(distDir, f));
        }
        const duplicates = [...basenameMap.entries()].filter(([, list]) => list.length > 1);
        expect(duplicates).toEqual([]);

        // 2. Todas las referencias en dist/index.html existen en WebUI/dist/
        const html = fs.readFileSync(distIndexPath, 'utf8');
        const htmlRefs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1]);
        expect(htmlRefs.length).toBeGreaterThan(0);

        const referencedBasenames = new Set();
        for (const ref of htmlRefs) {
            if (/^https?:|^data:/i.test(ref)) continue;
            const rel = ref.replace(/^\.\//, '').replace(/^\//, '').split(/[?#]/)[0];
            const diskFile = path.join(distDir, ...rel.split('/'));
            expect(fs.existsSync(diskFile), `Falta en WebUI/dist: ${rel}`).toBe(true);
            referencedBasenames.add(path.basename(rel).toLowerCase());
        }

        // 3. Todas las url(...) locales de assets/index.css existen en WebUI/dist/
        const cssPath = path.join(distDir, 'assets', 'index.css');
        if (fs.existsSync(cssPath)) {
            const css = fs.readFileSync(cssPath, 'utf8');
            const cssUrls = [...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map((m) => m[1]);
            for (const u of cssUrls) {
                if (/^https?:|^data:/i.test(u)) continue;
                const clean = u.split(/[?#]/)[0];
                const base = path.basename(clean).toLowerCase();
                expect(basenameMap.has(base), `Falta asset CSS en WebUI/dist: ${u}`).toBe(true);
                referencedBasenames.add(base);
            }
        }

        // 4. Si BinaryData1.cpp esta generado, verificar originalFilenames[]
        const bd1Path = path.join(ROOT, 'build', 'juce_binarydata_ABDEep_WebUI', 'JuceLibraryCode', 'BinaryData1.cpp');
        if (fs.existsSync(bd1Path)) {
            const bd1 = fs.readFileSync(bd1Path, 'utf8');
            const origMatch = bd1.match(/originalFilenames\[\]\s*=\s*\{([\s\S]*?)\};/);
            expect(origMatch).not.toBeNull();
            const origs = new Set(
                [...origMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1].toLowerCase()),
            );

            for (const base of referencedBasenames) {
                expect(origs.has(base), `Falta en BinaryData::originalFilenames: ${base}`).toBe(true);
            }
            for (const letter of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) {
                expect(origs.has(`synth bank ${letter.toLowerCase()}.syx`)).toBe(true);
            }
        }
    });
});
