/**
 * @purpose Vitest coverage for Phase 9 — Extended LfoAnalog controls, waveform evaluator,
 * LCD formatting and classic DM12 compatibility gating/downgrade.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const JS_DIR = path.join(__dirname, '..', 'js');

function loadScriptsInSandbox(relFiles, initialGlobals = {}) {
    const win = Object.assign({ PANEL_TEMPLATES: {}, panelEditState: { panelActiveLfo: 1 } }, initialGlobals.window || {});
    const sandbox = Object.assign({
        window: win,
        globalThis: win,
        console,
        Math,
        parseInt,
        parseFloat,
        isNaN,
        Uint8Array,
        Array,
        Object,
        Set,
        Map,
        JSON,
    }, initialGlobals);
    sandbox.window = win;
    win.window = win;
    vm.createContext(sandbox);
    for (const rel of relFiles) {
        const code = fs.readFileSync(path.join(JS_DIR, rel), 'utf8');
        vm.runInContext(code, sandbox, { filename: rel });
    }
    return { sandbox, win };
}

describe('Fase 9 — LFO Extended Mode (WebUI)', () => {
    it('PANEL_TEMPLATES.LFO preserva 7 data-shape clásicos y renderiza subpanel extendido con 20 divisiones', () => {
        const { win } = loadScriptsInSandbox(['panel_templates.js']);
        const html = win.PANEL_TEMPLATES.LFO('lfo1_');
        const shapeMatches = html.match(/data-shape="\d"/g);
        expect(shapeMatches.length).toBe(7);

        expect(html).toContain('id="lfo-ext-mode-box" data-param="lfo1_ext_mode"');
        expect(html).toContain('id="lfo-ext-subpanel"');
        expect(html).toContain('id="lfo-tempo-sync-box" data-param="lfo1_tempo_sync"');
        expect(html).toContain('id="lfo-sync-div-select" class="modal-select" data-param="lfo1_sync_div"');
        expect(html).toContain('id="lfo-pulse25-box" data-param="lfo1_pulse25"');
        expect(html).toContain('id="lfo-polarity-box" data-param="lfo1_polarity"');
        expect(html).toContain('data-param="lfo1_depth"');

        const opts = html.match(/<option value="\d+"/g);
        expect(opts.length).toBe(20);
        for (const label of ['32/1', '1/4', '1/8T', '1/16D']) {
            expect(html).toContain(label);
        }
        for (const ks of ['Voice', 'Beat', 'Free']) {
            expect(html).toContain(ks);
        }
    });

    it('formatParamValue formatea los 14 parámetros extendidos de LFO 1 y LFO 2', async () => {
        const { sandbox, win } = loadScriptsInSandbox(['byte-map.js']);
        const prevWin = globalThis.window;
        globalThis.window = win;
        await import('../js/byte_map_data.js');
        await import('../js/bridge-param-maps.js');
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
        // Re-run byte-map.js after BYTE_MAP & BRIDGE_PARAM_MAPS are on win
        const bmCode = fs.readFileSync(path.join(JS_DIR, 'byte-map.js'), 'utf8');
        vm.runInContext(bmCode, sandbox, { filename: 'byte-map.js' });
        const fmt = win.formatParamValue;

        expect(fmt('lfo1_ext_mode', 0)).toBe('OFF');
        expect(fmt('lfo1_ext_mode', 1)).toBe('ON');
        expect(fmt('lfo2_tempo_sync', 1)).toBe('ON');
        expect(fmt('lfo2_pulse25', 1)).toBe('ON');
        expect(fmt('lfo1_sync_div', 0)).toBe('32/1');
        expect(fmt('lfo1_sync_div', 7 / 19)).toBe('1/4');
        expect(fmt('lfo2_sync_div', 1.0)).toBe('1/16D');
        expect(fmt('lfo1_keysync_mode', 0)).toBe('Voice');
        expect(fmt('lfo1_keysync_mode', 0.5)).toBe('Beat');
        expect(fmt('lfo2_keysync_mode', 1.0)).toBe('Free');
        expect(fmt('lfo1_polarity', 0)).toBe('Bipolar');
        expect(fmt('lfo1_polarity', 1)).toBe('Unipolar');
        expect(fmt('lfo1_depth', 0)).toBe('BYPASS (0%)');
        expect(fmt('lfo2_depth', 0.65)).toBe('65%');
    });

    it('_evalLfoWaveform(7) evalúa Pulse 25% y _drawLfoGraph aplica polaridad unipolar y depth', () => {
        const calls = [];
        const ctx = {
            beginPath() {},
            moveTo(x, y) { calls.push({ cmd: 'M', x, y }); },
            lineTo(x, y) { calls.push({ cmd: 'L', x, y }); },
            stroke() {},
        };
        const { win } = loadScriptsInSandbox(['panel_graphics_base.js', 'panel_graphics_lfo.js'], {
            window: { pgHexToRgba: () => 'rgba(0,0,0,0.5)' },
        });

        expect(win._evalLfoWaveform(7, 0.0, 0)).toBe(1.0);
        expect(win._evalLfoWaveform(7, 0.1, 0)).toBe(1.0);   // pct=0.1 -> angle = 0.4*PI (< 0.5*PI en ciclo 1)
        expect(win._evalLfoWaveform(7, 0.15, 0)).toBe(-1.0); // pct=0.15 -> angle = 0.6*PI (> 0.5*PI)
        expect(win._evalLfoWaveform(7, 0.0, Math.PI * 0.6)).toBe(-1.0);

        // Con ext_mode + polarity Unipolar + depth 0.5 sobre canvas 120x100 (centerY=50, graphH=80)
        // Ningún punto de la onda debe bajar de centerY (y <= 50)
        calls.length = 0;
        win._drawLfoGraph(ctx, 120, 100, { waveform: '#ffaa00' }, {
            lfo1_ext_mode: 1.0,
            lfo1_pulse25: 1.0,
            lfo1_polarity: 1.0,
            lfo1_depth: 0.5,
        }, { panelActiveLfo: 1, _animTime: 0 });
        const mainWave = calls.slice(0, 100);
        expect(Math.max(...mainWave.map((c) => c.y))).toBeLessThanOrEqual(50.0001);
        expect(Math.min(...mainWave.map((c) => c.y))).toBeCloseTo(30.0, 4);
    });

    it('bindPanelLfoControls y _handleLfoParamChange sincronizan subpanel extendido, BPM Sync label y pulse25', () => {
        const makeEl = (id, attrs = {}) => {
            const cls = new Set();
            return {
                id,
                style: {},
                value: '',
                innerText: '',
                innerHTML: '',
                textContent: '',
                _attrs: { ...attrs },
                _listeners: {},
                classList: {
                    add(c) { cls.add(c); },
                    remove(c) { cls.delete(c); },
                    contains(c) { return cls.has(c); },
                    toggle(c, f) {
                        const on = f === undefined ? !cls.has(c) : Boolean(f);
                        if (on) { cls.add(c); } else { cls.delete(c); }
                        return on;
                    },
                },
                getAttribute(k) { return this._attrs[k] ?? null; },
                addEventListener(ev, fn) { (this._listeners[ev] ??= []).push(fn); },
                querySelector() { return null; },
            };
        };

        const setParameter = [];
        const bridge = {
            parameterCache: { lfo1_ext_mode: 1.0, lfo1_tempo_sync: 1.0, lfo1_sync_div: 8 / 19.0 },
            setParameter(id, v) {
                this.parameterCache[id] = v;
                setParameter.push([id, v]);
            },
        };
        const subpanel = makeEl('lfo-ext-subpanel');
        const extBox = makeEl('lfo-ext-mode-box', { 'data-param': 'lfo1_ext_mode' });
        const tempoBox = makeEl('lfo-tempo-sync-box', { 'data-param': 'lfo1_tempo_sync' });
        const p25Box = makeEl('lfo-pulse25-box', { 'data-param': 'lfo1_pulse25' });
        const divSelect = makeEl('lfo-sync-div-select', { 'data-param': 'lfo1_sync_div' });
        const rateLabel = makeEl('');
        const shapeRow0 = makeEl('', { 'data-shape': '0', 'data-param': 'lfo1_shape' });
        const ksRow1 = makeEl('', { 'data-val': '1', 'data-param': 'lfo1_keysync_mode' });

        const container = {
            innerHTML: '',
            querySelector(sel) { return sel === '[data-param="lfo1_rate"] .label' ? rateLabel : null; },
            querySelectorAll(sel) {
                if (sel === '.shape-led-row[data-shape]') { return [shapeRow0]; }
                if (sel === '.lfo-keysync-mode-led-row') { return [ksRow1]; }
                if (sel === '.toggle-box') { return [extBox, tempoBox, p25Box]; }
                return [];
            },
        };
        const byId = {
            'lfo-ext-subpanel': subpanel,
            'lfo-ext-mode-box': extBox,
            'lfo-tempo-sync-box': tempoBox,
            'lfo-pulse25-box': p25Box,
            'lfo-sync-div-select': divSelect,
        };
        const { win } = loadScriptsInSandbox(
            ['panel_templates.js', 'panel_controls_lfo_vca.js', 'panel_param_handler_voice.js'],
            {
                document: {
                    getElementById(id) { return id === 'panel-dynamic-controls' ? container : (byId[id] || null); },
                },
                getBridge: () => bridge,
                window: { drawPanelGraphic: () => {} },
            },
        );

        const titleEl = makeEl('');
        win.bindPanelLfoControls(container, { panelActiveLfo: 1 }, titleEl);
        expect(subpanel.style.display).toBe('block');
        expect(rateLabel.innerText).toBe('BPM Sync');
        expect(divSelect.value).toBe(8);

        ksRow1._listeners.click[0]();
        expect(setParameter.at(-1)).toEqual(['lfo1_keysync_mode', 0.5]);

        divSelect.value = '12';
        divSelect._listeners.change[0]();
        expect(setParameter.at(-1)).toEqual(['lfo1_sync_div', 12 / 19.0]);

        win._handleLfoParamChange('lfo1_ext_mode', 0.0, { panelActiveLfo: 1 });
        expect(subpanel.style.display).toBe('none');
        expect(rateLabel.innerText).toBe('Rate');
    });

    it('inspectPatchAdvancedFeatures y convertPatchToClassicDM12 detectan y degradan LFO Extended Mode', () => {
        const { win } = loadScriptsInSandbox(['browser_io_parse_import.js'], {
            Logger: console,
            parseSysexText: () => null,
            parseSyxFile: () => null,
        });

        const patch = {
            name: 'Ext LFO Lead',
            params: { lfo1_ext_mode: 1.0, lfo1_tempo_sync: 1.0, lfo1_pulse25: 1.0, lfo1_polarity: 1.0, lfo1_depth: 0.4 },
        };
        const inspection = win.inspectPatchAdvancedFeatures(patch);
        expect(inspection.isAdvanced).toBe(true);
        expect(inspection.compatibilityLevel).toBe('pro_exclusive');
        expect(inspection.reasons).toContain('LFO1: Extended Mode');

        const classic = win.convertPatchToClassicDM12(patch);
        expect(classic.params.lfo1_ext_mode).toBe(0.0);
        expect(classic.params.lfo1_tempo_sync).toBe(0.0);
        expect(classic.params.lfo1_pulse25).toBe(0.0);
        expect(classic.params.lfo1_polarity).toBe(0.0);
        expect(classic.params.lfo1_depth).toBe(1.0);
        expect(win.inspectPatchAdvancedFeatures(classic).isAdvanced).toBe(false);
    });
});
