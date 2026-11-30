/**
 * @deprecated DEAD CODE / CÓDIGO MUERTO
 * Reemplazado por ABDScope (@abdsynths/shared/scope / OscilloscopeModal).
 * Conservado temporalmente para pruebas unitarias de regresión.
 *
 * @purpose VCF filter response overlay on top of the real-time oscilloscope spectrum.
 */

window._drawFilterOverlay = function(ctx, padding, w, top, bot, graphH, graphW) {
    const tok = function(k) { return typeof window.getThemeToken === 'function' ? window.getThemeToken(k) : 'var(' + k + ')'; };
    const withAlpha = function(c, a) { return typeof window.withColorAlpha === 'function' ? window.withColorAlpha(c, a) : c; };
    const cache = getBridge() ? getBridge().parameterCache : null;
    if (!cache) {return;}

    const rawCutoff = cache['vcf_cutoff'];
    if (rawCutoff === undefined || rawCutoff === null) {return;}
    const vcfCutoff = Math.max(0, Math.min(1, rawCutoff));
    const vcfRes = cache['vcf_resonance'] !== undefined ? Math.max(0, Math.min(1, cache['vcf_resonance'])) : 0;
    const vcfModel = cache['vcf_model'] !== undefined ? Math.round(cache['vcf_model']) : 0;

    let filterType = 0;
    let filterName = '';
    if (vcfModel === 0) {
        filterType = 0;
        filterName = 'OTA LP';
    } else if (vcfModel === 1) {
        const moogSub = cache['vcf_moog_submode'] !== undefined ? Math.round(cache['vcf_moog_submode']) : 0;
        filterType = moogSub;
        filterName = 'Moog ' + (moogSub === 0 ? 'LP' : moogSub === 1 ? 'BP' : 'HP');
    } else if (vcfModel === 2) {
        const korgSub = cache['vcf_korg_submode'] !== undefined ? Math.round(cache['vcf_korg_submode']) : 0;
        filterType = korgSub === 0 ? 0 : 2;
        filterName = 'MS-20 ' + (korgSub === 0 ? 'LP' : 'HP');
    }

    const poleMode = cache['vcf_pole_mode'] !== undefined ? Math.round(cache['vcf_pole_mode']) : 0;
    if (filterName) {
        filterName += ' ' + (poleMode === 0 ? '24dB' : '12dB');
    }

    const cutoffHz = 20 * Math.pow(1000, vcfCutoff);
    const normX = Math.log(cutoffHz / 20) / Math.log(20000 / 20);
    const cutoffX = padding + Math.round(normX * graphW);

    ctx.strokeStyle = tok('--scope-flt-line');
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(cutoffX, top);
    ctx.lineTo(cutoffX, bot);
    ctx.stroke();
    ctx.setLineDash([]);

    const shadowColor = tok('--scope-flt-fill');
    if (filterType === 0) {
        ctx.fillStyle = shadowColor;
        ctx.fillRect(cutoffX, top, w - cutoffX, bot - top);
    } else if (filterType === 2) {
        ctx.fillStyle = shadowColor;
        ctx.fillRect(padding, top, cutoffX - padding, bot - top);
    } else {
        ctx.fillStyle = shadowColor;
        ctx.fillRect(padding, top, cutoffX - padding, bot - top);
        ctx.fillRect(cutoffX, top, w - padding - cutoffX, bot - top);
    }

    ctx.strokeStyle = tok('--scope-flt-curve');
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    const steps = 60;
    for (let si = 0; si <= steps; si++) {
        const t = si / steps;
        const x = padding + t * graphW;
        const freqHz = 20 * Math.pow(20000 / 20, t);
        const response = _calcFilterResponseLocal(freqHz, cutoffHz, vcfRes, filterType, poleMode);
        const y = top + (1 - response) * (graphH * 0.8);

        if (si === 0) {ctx.moveTo(x, y);}
        else {ctx.lineTo(x, y);}
    }
    ctx.stroke();

    if (vcfRes > 0.05) {
        const peakBoost = vcfRes * 8;
        const peakH = Math.min(graphH * 0.6, 4 + peakBoost * 3);
        const peakTopY = top + 2;
        const peakSpread = Math.max(2, 6 + vcfRes * 20);

        ctx.fillStyle = withAlpha(tok('--scope-flt-res'), 0.3 + vcfRes * 0.4);
        ctx.beginPath();
        ctx.ellipse(cutoffX, peakTopY + peakH - 2, peakSpread, peakH, 0, Math.PI, 0, true);
        ctx.fill();
    }

    if (filterName && graphH > 60) {
        ctx.fillStyle = tok('--scope-flt-label');
        ctx.font = '6.5px Share Tech Mono, monospace';
        ctx.textAlign = 'left';
        const labelX = padding + 4;
        const labelY = top + 10;
        ctx.fillText(filterName, labelX, labelY);

        const freqLabel = cutoffHz < 1000 ? Math.round(cutoffHz) + 'Hz' : (cutoffHz / 1000).toFixed(1) + 'kHz';
        ctx.fillStyle = tok('--scope-flt-freq');
        ctx.font = '6px Share Tech Mono, monospace';
        ctx.fillText(freqLabel, labelX, labelY + 10);
        ctx.textAlign = 'left';
    }
};

function _calcFilterResponseLocal(freqHz, cutoffHz, res, type, poles) {
    if (cutoffHz <= 0) {return (type === 2) ? 1 : 0;}

    const ratio = freqHz / cutoffHz;
    const slope = (poles === 0) ? 4 : 2;

    let response;
    if (type === 0) {
        response = 1 / (1 + Math.pow(ratio, 2 * slope));
    } else if (type === 2) {
        response = 1 / (1 + Math.pow(1 / Math.max(ratio, 0.001), 2 * slope));
    } else {
        response = Math.max(0, 2 * ratio / (1 + ratio * ratio));
    }

    if (res > 0.01 && type !== 1) {
        const peakWidth = 1 + res * 5;
        const peakGain = 1 + res * 2.5;
        const peak = peakGain / (1 + Math.pow((freqHz / cutoffHz - 1) * peakWidth, 2));
        response = Math.min(1, response + (peak - 1) * res * 0.6);
    }

    return Math.max(0, Math.min(1, response));
}
