/**
 * @purpose Web Audio API fallback synthesizer engine (_wasmNoteOn).
 * @depends wasm_bridge_synth_env.js (window._wasmEnvMath), wasm_bridge_synth_off.js (_wasmNoteOff)
 * Called by WasmBridge when AudioWorklet/WASM is not active.
 */

(function() {
    'use strict';

    /**
     * Build and start a polyphonic voice using Web Audio API nodes (fallback).
     * Emulates: OSC1 + OSC2 + Noise -> VCF (ENV2) -> VCA (ENV1) -> masterGain
     * @param {object} bridge - The WasmBridge instance (provides audioCtx, masterGain, activeVoices)
     * @param {number} note - MIDI note number (0-127)
     * @param {number} velocity - Note velocity (0.0-1.0)
     */
    window._wasmNoteOn = function(bridge, note, velocity) {
        if (!bridge.audioCtx || !bridge.masterGain) {return;}

        window._wasmNoteOff(bridge, note);

        const math = window._wasmEnvMath;

        try {
            const cache = (typeof getBridge === 'function' && getBridge()) ? getBridge().parameterCache : {};
            const p = function(id, def) { return cache[id] !== undefined ? cache[id] : def; };
            const now = bridge.audioCtx.currentTime;

            // -- OSC1: Waveforms --
            const osc1RangeVal = Math.round(p('osc1_range', 1));
            const osc1OctShift = [-12, 0, 12][osc1RangeVal] || 0;
            const freq1 = 440 * Math.pow(2, (note + osc1OctShift - 69) / 12);

            const squareEn = p('osc1_square_enable', 0) > 0.5;
            const sawEn = p('osc1_saw_enable', 1) > 0.5;

            const oscNodes = [];
            const mixGain = bridge.audioCtx.createGain();

            if (sawEn || (!sawEn && !squareEn)) {
                const osc1s = bridge.audioCtx.createOscillator();
                osc1s.type = 'sawtooth';
                osc1s.frequency.setValueAtTime(freq1, now);
                const g1s = bridge.audioCtx.createGain();
                g1s.gain.setValueAtTime(squareEn ? 0.5 : 0.7, now);
                osc1s.connect(g1s);
                g1s.connect(mixGain);
                osc1s.start(now);
                oscNodes.push({ osc: osc1s, gain: g1s });
            }

            if (squareEn) {
                const osc1p = bridge.audioCtx.createOscillator();
                osc1p.type = 'square';
                osc1p.frequency.setValueAtTime(freq1, now);
                const g1p = bridge.audioCtx.createGain();
                g1p.gain.setValueAtTime(sawEn ? 0.5 : 0.7, now);
                osc1p.connect(g1p);
                g1p.connect(mixGain);
                osc1p.start(now);
                oscNodes.push({ osc: osc1p, gain: g1p });
            }

            // -- OSC2 --
            const osc2Level = p('osc2_level', 0.5);
            if (osc2Level > 0.01) {
                const osc2RangeVal = Math.round(p('osc2_range', 1));
                const osc2OctShift = [-12, 0, 12][osc2RangeVal] || 0;
                const osc2PitchRaw = p('osc2_pitch', 0.5);
                const osc2Detune = (osc2PitchRaw - 0.5) * 24;
                const freq2 = 440 * Math.pow(2, (note + osc2OctShift + osc2Detune - 69) / 12);

                const osc2 = bridge.audioCtx.createOscillator();
                osc2.type = 'sawtooth';
                osc2.frequency.setValueAtTime(freq2, now);
                const g2 = bridge.audioCtx.createGain();
                g2.gain.setValueAtTime(osc2Level * 0.7, now);
                osc2.connect(g2);
                g2.connect(mixGain);
                osc2.start(now);
                oscNodes.push({ osc: osc2, gain: g2 });
            }

            // -- Noise --
            const noiseLevel = p('noise_level', 0);
            let noiseSource = null;
            if (noiseLevel > 0.02) {
                const bufSize = bridge.audioCtx.sampleRate * 2;
                const noiseBuf = bridge.audioCtx.createBuffer(1, bufSize, bridge.audioCtx.sampleRate);
                const data = noiseBuf.getChannelData(0);
                for (let i = 0; i < bufSize; i++) {data[i] = Math.random() * 2 - 1;}
                noiseSource = bridge.audioCtx.createBufferSource();
                noiseSource.buffer = noiseBuf;
                noiseSource.loop = true;
                const ng = bridge.audioCtx.createGain();
                ng.gain.setValueAtTime(noiseLevel * 0.5, now);
                noiseSource.connect(ng);
                ng.connect(mixGain);
                noiseSource.start(now);
            }

            // -- VCF (Filtro) --
            const filter = bridge.audioCtx.createBiquadFilter();
            filter.type = 'lowpass';
            const rawCutoff = p('vcf_cutoff', 0.7);
            const vcfResNorm = p('vcf_resonance', 0.2);
            const rawVcfEnvDepth = p('vcf_env_depth', 0.5);
            const vcfEnvDepthSigned = (rawVcfEnvDepth - 0.5) * 2.0;

            const baseCutoffHz = math.cutoffHz(rawCutoff);
            const qVal = 0.7 + vcfResNorm * 18.0;
            filter.Q.setValueAtTime(qVal, now);

            // -- ENV2 (VCF Envelope -- Filtro) --
            // Seguro >= 2 ms para Web Audio setValueCurveAtTime
            const env2A = Math.max(0.002, math.envTimeSec(p('env2_attack', 0.01)));
            const env2D = Math.max(0.002, math.envTimeSec(p('env2_decay', 0.3)));
            const env2S = Math.max(0, Math.min(1, p('env2_sustain', 0.5)));

            if (Math.abs(vcfEnvDepthSigned) > 0.02) {
                const vcfAtkHz = math.buildFreqCurve(p('env2_attack_curve', 0.5),
                    0.0, 1.0, 'attack', rawCutoff, vcfEnvDepthSigned);
                const vcfDecHz = math.buildFreqCurve(p('env2_decay_curve', 0.5),
                    1.0, env2S, 'decay', rawCutoff, vcfEnvDepthSigned);
                filter.frequency.setValueCurveAtTime(vcfAtkHz, now, env2A);
                filter.frequency.setValueCurveAtTime(vcfDecHz, now + env2A + 0.001, env2D);
            } else {
                filter.frequency.setValueAtTime(baseCutoffHz, now);
            }

            // -- HPF --
            const hpfCutoff = p('hpf_cutoff', 0);
            let hpf = null;
            if (hpfCutoff > 0.02) {
                hpf = bridge.audioCtx.createBiquadFilter();
                hpf.type = 'highpass';
                hpf.frequency.setValueAtTime(20 + Math.pow(hpfCutoff, 2) * 8000, now);
                hpf.Q.setValueAtTime(0.7, now);
            }

            // -- ENV1 (VCA Envelope -- Amplificador / Volumen) --
            const vcaGain = bridge.audioCtx.createGain();
            const rawVcaLevel = p('vca_level', 0.8);
            const vcaLevelNorm = Math.max(0.1, rawVcaLevel);
            // Seguro >= 2 ms para Web Audio setValueCurveAtTime
            const env1A = Math.max(0.002, math.envTimeSec(p('env1_attack', 0.005)));
            const env1D = Math.max(0.002, math.envTimeSec(p('env1_decay', 0.3)));
            const env1S = Math.max(0.0, p('env1_sustain', 0.8));
            const peakGain = Math.max(0.1, (velocity || 0.8) * 0.6 * vcaLevelNorm);
            const sustainGain = Math.max(0.001, peakGain * env1S);

            const vcaAtk = math.buildEnvCurve(p('env1_attack_curve', 0.5), 0.001, peakGain, 'attack');
            const vcaDec = math.buildEnvCurve(p('env1_decay_curve', 0.5), peakGain, sustainGain, 'decay');
            vcaGain.gain.setValueCurveAtTime(vcaAtk, now, env1A);
            vcaGain.gain.setValueCurveAtTime(vcaDec, now + env1A + 0.001, env1D);

            // -- Signal chain: mixGain -> filter -> [hpf] -> vcaGain -> masterGain --
            mixGain.connect(filter);
            if (hpf) {
                filter.connect(hpf);
                hpf.connect(vcaGain);
            } else {
                filter.connect(vcaGain);
            }
            vcaGain.connect(bridge.masterGain);

            bridge.activeVoices[note] = {
                oscNodes: oscNodes,
                noiseSource: noiseSource,
                filter: filter,
                hpf: hpf,
                vcaGain: vcaGain,
                mixGain: mixGain,
                envParams: {
                    cutoffNorm: rawCutoff,
                    envDepthSigned: vcfEnvDepthSigned,
                    env2Sustain: env2S
                }
            };
        } catch (e) {
            console.warn('[WasmBridge] Error en sintetizador Web Audio:', e);
        }
    };
})();
