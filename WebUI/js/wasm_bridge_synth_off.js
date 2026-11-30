/**
 * @purpose Web Audio fallback voice release (_wasmNoteOff) extracted from wasm_bridge_synth.js.
 * @depends wasm_bridge_synth_env.js (window._wasmEnvMath, window._wasmStartReleaseCurve)
 */

(function() {
    'use strict';

    /**
     * Release a voice: curves the VCF/VCA down to their targets, stops oscillators, cleanup.
     * @param {object} bridge - The WasmBridge instance
     * @param {number} note - MIDI note number to release
     */
    window._wasmNoteOff = function(bridge, note) {
        if (!bridge || !bridge.activeVoices || !bridge.activeVoices[note] || !bridge.audioCtx) {return;}

        const voice = bridge.activeVoices[note];
        delete bridge.activeVoices[note];

        const math = window._wasmEnvMath;
        const startReleaseCurve = window._wasmStartReleaseCurve;

        try {
            const now = bridge.audioCtx.currentTime;
            const cache = (typeof getBridge === 'function' && getBridge()) ? getBridge().parameterCache : {};
            const p = function(id, def) { return cache[id] !== undefined ? cache[id] : def; };

            const env1R = Math.max(0.002, math.envTimeSec(p('env1_release', 0.3)));
            const env2R = Math.max(0.002, math.envTimeSec(p('env2_release', 0.3)));

            if (voice.vcaGain && voice.vcaGain.gain) {
                const g = voice.vcaGain.gain;
                const currentGain = Math.max(0.001, g.value || 0.001);
                startReleaseCurve(g,
                    math.buildEnvCurve(p('env1_release_curve', 0.5), currentGain, 0.0001, 'release'),
                    now, env1R);
            }

            if (voice.filter && voice.filter.frequency && voice.envParams) {
                const f = voice.filter.frequency;
                const ep = voice.envParams;
                const currentFreq = Math.max(10, f.value || math.cutoffHz(ep.cutoffNorm));
                const levelNow = Math.log(currentFreq / math.VCF_MIN_HZ) / Math.log(math.VCF_CURVE_BASE);
                let envStart = 0.0;
                if (Math.abs(ep.envDepthSigned) > 1.0e-6) {
                    envStart = (levelNow - ep.cutoffNorm) / ep.envDepthSigned;
                }
                envStart = Math.max(0, Math.min(1, envStart));
                startReleaseCurve(f,
                    math.buildFreqCurve(p('env2_release_curve', 0.5),
                        envStart, 0.0, 'release',
                        ep.cutoffNorm, ep.envDepthSigned),
                    now, env2R);
            }

            const stopTime = now + Math.max(env2R, env1R) + 0.05;
            if (voice.oscNodes) {
                voice.oscNodes.forEach(function(n) {
                    try { if (n.osc) { n.osc.stop(stopTime); } } catch (e) {}
                });
            }
            if (voice.noiseSource) {
                try { voice.noiseSource.stop(stopTime); } catch (e) {}
            }

            const cleanupDelay = (Math.max(env2R, env1R) + 0.2) * 1000;
            setTimeout(function() {
                if (voice.oscNodes) {
                    voice.oscNodes.forEach(function(n) {
                        try { if (n.osc) { n.osc.disconnect(); } } catch (e) {}
                    });
                }
                if (voice.noiseSource) { try { voice.noiseSource.disconnect(); } catch (e) {} }
                if (voice.filter) { try { voice.filter.disconnect(); } catch (e) {} }
                if (voice.hpf) { try { voice.hpf.disconnect(); } catch (e) {} }
                if (voice.vcaGain) { try { voice.vcaGain.disconnect(); } catch (e) {} }
                if (voice.mixGain) { try { voice.mixGain.disconnect(); } catch (e) {} }
            }, cleanupDelay);
        } catch (e) {
            console.warn('[WasmBridge] Error liberando voz en _wasmNoteOff:', e);
        }
    };
})();
