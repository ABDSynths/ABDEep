/**
 * ABD Eep — oscilloscope_renderer.js
 * Dibujo de la superposición analítica del filtro VCF sobre el canvas FFT.
 * Extraído de oscilloscope_modal.js (B9c).
 */

export const DEEPMIND_SCOPE_TAPS = Object.freeze([
  { id: 'master_out', name: 'Master Out' },
  { id: 'pre_fx', name: 'Pre FX' },
]);

/**
 * Calcula y dibuja la curva de respuesta analítica del filtro VCF de DeepMind
 * sobre el canvas del espectro FFT usando las métricas logarítmicas de ABDScope.
 * @param {CanvasRenderingContext2D} ctx - contexto del canvas
 * @param {object} metrics - {width, height, minFreq, maxFreq, logMinFreq, logRange}
 */
export function drawDeepMindFilterOverlay(ctx, metrics) {
  const bridge = typeof window.getBridge === 'function' ? window.getBridge() : null;
  const cache = bridge ? bridge.parameterCache : null;
  if (!cache) {return;}

  const rawCutoff = cache['vcf_cutoff'];
  if (rawCutoff === undefined || rawCutoff === null) {return;}
  const vcfCutoff = Math.max(0, Math.min(1, rawCutoff));
  const vcfRes = cache['vcf_resonance'] !== undefined ? Math.max(0, Math.min(1, cache['vcf_resonance'])) : 0;
  const vcfModel = cache['vcf_model'] !== undefined ? Math.round(cache['vcf_model']) : 0;

  let filterType = 0; // 0=LP, 1=BP, 2=HP
  let filterName = 'OTA LP';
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
  const w = metrics.width;
  const h = metrics.height;
  const minFreq = metrics.minFreq || 20.0;
  const maxFreq = metrics.maxFreq || 20000.0;
  const logMin = metrics.logMinFreq ?? Math.log10(minFreq);
  const logRange = metrics.logRange ?? (Math.log10(maxFreq) - logMin);

  const normX = (Math.log10(Math.max(minFreq, Math.min(maxFreq, cutoffHz))) - logMin) / logRange;
  const cutoffX = Math.round(normX * w);

  ctx.save();

  // Línea discontinua de frecuencia de corte
  ctx.strokeStyle = 'rgba(255, 153, 0, 0.75)';
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 3]);
  ctx.beginPath();
  ctx.moveTo(cutoffX, 0);
  ctx.lineTo(cutoffX, h);
  ctx.stroke();
  ctx.setLineDash([]);

  // Curva de atenuación analítica
  ctx.strokeStyle = 'rgba(255, 204, 0, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();

  const steps = 70;
  for (let si = 0; si <= steps; si++) {
    const t = si / steps;
    const x = t * w;
    const freqHz = Math.pow(10, logMin + t * logRange);
    let response = 1.0;

    if (typeof window._calcFilterResponseLocal === 'function') {
      response = window._calcFilterResponseLocal(freqHz, cutoffHz, vcfRes, filterType, poleMode);
    } else {
      // Fallback analítico si no está cargada la función local
      const ratio = freqHz / cutoffHz;
      const order = poleMode === 0 ? 4 : 2;
      response = 1.0 / Math.sqrt(1 + Math.pow(ratio, 2 * order));
    }

    const y = h - (response * (h * 0.82) + (h * 0.08));
    if (si === 0) {ctx.moveTo(x, y);}
    else {ctx.lineTo(x, y);}
  }
  ctx.stroke();

  // Resonancia (pico visual en corte)
  if (vcfRes > 0.05) {
    const peakH = Math.min(h * 0.4, 4 + vcfRes * 25);
    ctx.fillStyle = 'rgba(255, 153, 0, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cutoffX, Math.max(8, h * 0.25), Math.max(3, 8 + vcfRes * 18), peakH, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rótulo del filtro
  ctx.fillStyle = 'rgba(255, 204, 0, 0.9)';
  ctx.font = '9px "Share Tech Mono", monospace';
  ctx.textAlign = 'left';
  const freqLabel = cutoffHz < 1000 ? Math.round(cutoffHz) + 'Hz' : (cutoffHz / 1000).toFixed(1) + 'kHz';
  ctx.fillText(`${filterName} · ${freqLabel}`, Math.max(8, Math.min(w - 140, cutoffX + 4)), 16);

  ctx.restore();
}
