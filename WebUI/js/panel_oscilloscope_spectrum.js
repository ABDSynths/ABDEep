/**
 * @deprecated DEAD CODE / CÓDIGO MUERTO
 * Reemplazado por ABDScope (@abdsynths/shared/scope / OscilloscopeModal).
 * Conservado temporalmente para pruebas unitarias de regresión.
 *
 * @purpose FFT spectrum rendering for the real-time oscilloscope.
 * Filter overlay extracted to panel_oscilloscope_filter.js.
 */

window._drawSpectrum = function(ctx, freqData, top, bot, w, colors) {
    const graphH = bot - top;
    if (graphH < 4) {return;}

    const state = window.panelEditState || {};
    const padding = 3;
    const graphW = w - padding * 2;
    const numBars = 40;
    const barSpacing = 1;
    const barW = Math.max(2, Math.floor((graphW - barSpacing * (numBars - 1)) / numBars));
    const totalBarWidth = numBars * barW + (numBars - 1) * barSpacing;
    const offsetX = padding + Math.floor((graphW - totalBarWidth) / 2);

    if (!state._specPeakDecay) {state._specPeakDecay = new Array(numBars).fill(0);}

    for (let i = 0; i < numBars; i++) {
        const binIdx = Math.floor(Math.pow(i / numBars, 0.8) * freqData.length);
        const rawVal = freqData[Math.min(binIdx, freqData.length - 1)];
        const norm = Math.min(1, rawVal / 255.0);
        const boostedNorm = Math.min(1, Math.pow(norm, 0.5) * 1.5);
        const barHeight = Math.max(1, boostedNorm * (graphH - 2));
        const x = offsetX + i * (barW + barSpacing);
        const y = bot - barHeight;

        const t = i / numBars;
        const bandToken = t < 0.33 ? '--mod-cat-gold' : (t < 0.66 ? '--mod-cat-teal' : '--mod-cat-blue');
        const baseColor = typeof window.getThemeToken === 'function' ? window.getThemeToken(bandToken) : colors.wave;
        const alpha = 0.6 + boostedNorm * 0.4;

        ctx.fillStyle = typeof window.withColorAlpha === 'function' ? window.withColorAlpha(baseColor, alpha) : colors.wave;
        ctx.fillRect(x, y, barW, barHeight);

        state._specPeakDecay[i] = Math.max(boostedNorm, state._specPeakDecay[i] * 0.85);
        if (state._specPeakDecay[i] > 0.02) {
            const holdY = bot - state._specPeakDecay[i] * (graphH - 2);
            ctx.fillStyle = typeof window.getThemeToken === 'function' ? window.getThemeToken('--scope-spec-peak') : 'var(--scope-spec-peak)';
            ctx.fillRect(x, holdY, barW, 1);
        }
    }

    if (typeof window._drawFilterOverlay === 'function') {
        window._drawFilterOverlay(ctx, padding, w, top, bot, graphH, graphW);
    }

    ctx.fillStyle = colors.text;
    ctx.font = '6px Share Tech Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('20Hz', padding + 1, bot - 1);
    ctx.textAlign = 'center';
    ctx.fillText('1kHz', w / 2, bot - 1);
    ctx.textAlign = 'right';
    ctx.fillText('20kHz', w - padding, bot - 1);
    ctx.textAlign = 'left';
};
