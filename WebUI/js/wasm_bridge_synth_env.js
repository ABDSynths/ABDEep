/**
 * @purpose Parity envelope/VCF math and curve helpers extracted from wasm_bridge_synth.js.
 * Exposes window._wasmEnvMath and window._wasmStartReleaseCurve.
 *
 * PARIDAD CON EL MOTOR C++/WASM:
 *  1. Tiempos de etapa: T = norm * 10 (0 ... 10 s), delegando al spec si esta cargado.
 *  2. VCF cutoff: Hz = 15 * 550^norm (calibration.json: minHz=15, curveBase=550).
 *  3. Curvas de envolvente (0-255): applyCurve() de Envelope.cpp.
 */

(function() {
    'use strict';

    const ENV_TMIN = 0.0;         // s — el spec mide 0 (raw = 0)
    const ENV_TMAX = 10.0;        // s — medicion del repo: raw/255*10 = 0-10 s
    const ENV_CURVE_POINTS = 128; // resolucion del Float32Array para setValueCurveAtTime
    const VCF_MIN_HZ = 15;        // resources/calibration.json: transfer.vcfCutoff.minHz
    const VCF_CURVE_BASE = 550;   // resources/calibration.json: transfer.vcfCutoff.curveBase

    /** Normalizado (0-1) -> tiempo de etapa en segundos. */
    function envTimeSec(norm) {
        const n = Math.max(0, Math.min(1, norm));
        const spec = (typeof window !== 'undefined' && window.ParameterConversion)
            ? window.ParameterConversion : null;
        if (spec && spec.byId && spec.byId.env1_attack && spec.normalizedToDomain) {
            return spec.normalizedToDomain(spec.byId.env1_attack, n);
        }
        return ENV_TMIN + (ENV_TMAX - ENV_TMIN) * n;
    }

    /** Normalizado (0-1) -> cantidad de curva (-1 ... +1). */
    function curveSigned(norm) {
        const n = Math.max(0, Math.min(1, norm));
        const spec = (typeof window !== 'undefined' && window.ParameterConversion)
            ? window.ParameterConversion : null;
        const entry = spec && spec.byId ? spec.byId.env1_attack_curve : null;
        if (entry && spec.normalizedToDomain) {
            return spec.normalizedToDomain(entry, n);
        }
        return (n - 0.5) * 2.0;
    }

    /** Deformacion de la progresion de etapa — replica de Envelope::applyCurve. */
    function applyCurve(progress, curveAmount) {
        if (Math.abs(curveAmount) < 0.005) {return progress;}
        const exponent = (curveAmount < 0.0)
            ? 1.0 - curveAmount * 3.0
            : 1.0 / (1.0 + curveAmount * 3.0);
        return Math.pow(progress, exponent);
    }

    /** Progreso curvado para attack (polaridad invertida) o decay/release. */
    function stageProgress(p, amount, stage) {
        if (stage === 'attack') {return applyCurve(p, -amount);}
        return 1.0 - applyCurve(1.0 - p, amount);
    }

    /** Genera el Float32Array de valores para setValueCurveAtTime (VCA/ganancia). */
    function buildEnvCurve(curveNorm, startVal, endVal, stage, points) {
        const n = points || ENV_CURVE_POINTS;
        const arr = new Float32Array(n);
        const amount = curveSigned(curveNorm);
        for (let i = 0; i < n; i++) {
            const p = i / (n - 1);
            const curved = stageProgress(p, amount, stage);
            arr[i] = startVal + (endVal - startVal) * curved;
        }
        return arr;
    }

    /** Normalizado (0-1) -> Hz del VCF (15 * 550^lvl). */
    function cutoffHz(levelNorm) {
        const lvl = Math.max(0, Math.min(1, levelNorm));
        const hz = VCF_MIN_HZ * Math.pow(VCF_CURVE_BASE, lvl);
        return Math.max(10, Math.min(VCF_MIN_HZ * VCF_CURVE_BASE, hz));
    }

    /** Genera el Float32Array de Hz para filter.frequency (ENV2 sobre VCF). */
    function buildFreqCurve(curveNorm, startEnv, endEnv, stage, baseNorm, depth, points) {
        const n = points || ENV_CURVE_POINTS;
        const arr = new Float32Array(n);
        const amount = curveSigned(curveNorm);
        for (let i = 0; i < n; i++) {
            const p = i / (n - 1);
            const curved = stageProgress(p, amount, stage);
            const env = startEnv + (endEnv - startEnv) * curved;
            arr[i] = cutoffHz(baseNorm + env * depth);
        }
        return arr;
    }

    /** Cancela automatizacion futura del AudioParam y lanza release 1 ms despues. */
    function startReleaseCurve(param, curve, now, duration) {
        const safeDuration = Math.max(0.002, duration);
        if (typeof param.cancelAndHoldAtTime === 'function') {
            param.cancelAndHoldAtTime(now);
        } else {
            param.cancelScheduledValues(now);
            param.setValueAtTime(curve[0], now);
        }
        param.setValueCurveAtTime(curve, now + 0.001, safeDuration);
    }

    window._wasmEnvMath = {
        envTimeSec: envTimeSec,
        curveSigned: curveSigned,
        applyCurve: applyCurve,
        stageProgress: stageProgress,
        buildEnvCurve: buildEnvCurve,
        cutoffHz: cutoffHz,
        buildFreqCurve: buildFreqCurve,
        ENV_TMIN: ENV_TMIN,
        ENV_TMAX: ENV_TMAX,
        VCF_MIN_HZ: VCF_MIN_HZ,
        VCF_CURVE_BASE: VCF_CURVE_BASE,
        ENV_CURVE_POINTS: ENV_CURVE_POINTS
    };

    window._wasmStartReleaseCurve = startReleaseCurve;
})();
