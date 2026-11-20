(function() {
  if (!window.SequencerStepsCanvas) { return; }

  window.SequencerStepsCanvas.prototype._draw = function() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const dpr = this.dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w * dpr, h * dpr);
    ctx.scale(dpr, dpr);

    if (w < 20 || h < 20) {return;}

    const tok = function(k) { return typeof window.getThemeToken === 'function' ? window.getThemeToken(k) : 'var(' + k + ')'; };
    const stepW = w / 32;
    const midY = h / 2;
    const barMaxH = h * 0.42;

    ctx.font = '7px "Share Tech Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < 32; i++) {
      const x = i * stepW;
      const inActiveRange = i < this.seqLength;
      const isActiveStep = i === this.activeStep;
      const isHover = this._hoverStep === i;
      const val = this.values[i];
      const isSkip = this.skip[i];
      const pct = val / 127;

      ctx.fillStyle = !inActiveRange
        ? tok('--canvas-seq-dim-bg')
        : (isActiveStep ? tok('--canvas-seq-active-bg') : (isHover ? tok('--canvas-seq-hover-bg') : 'transparent'));
      ctx.fillRect(x + 0.5, 0, stepW - 1, h);

      if (inActiveRange && !isSkip) {
        const barH = Math.abs(pct) * barMaxH;
        const barY = pct >= 0 ? midY - barH : midY;
        const hue = pct >= 0 ? 140 : 330;
        const alpha = Math.max(0.3, Math.abs(pct) * 0.7 + 0.3);
        ctx.fillStyle = isActiveStep
          ? `hsla(${hue}, 80%, 60%, ${alpha})`
          : `hsla(${hue}, 50%, 45%, ${alpha * 0.7})`;
        ctx.fillRect(x + 2, barY, stepW - 4, Math.max(1, barH));
      }

      ctx.strokeStyle = tok('--canvas-seq-hover-bg');
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(x, midY);
      ctx.lineTo(x + stepW, midY);
      ctx.stroke();

      ctx.fillStyle = inActiveRange ? (isActiveStep ? tok('--canvas-seq-active-fg') : tok('--canvas-seq-num')) : tok('--canvas-seq-num-dim');
      ctx.fillText(i + 1, x + stepW / 2, 7);

      if (inActiveRange) {
        const displayVal = isSkip ? '--' : (val >= 0 ? '+' + val : String(val));
        ctx.fillStyle = isSkip ? tok('--canvas-seq-skip') : (isActiveStep ? tok('--canvas-seq-active-fg') : tok('--canvas-seq-val'));
        ctx.font = `bold ${Math.max(5, stepW * 0.3)}px "Share Tech Mono", monospace`;
        ctx.fillText(displayVal, x + stepW / 2, h - 8);
      }

      if (isActiveStep) {
        ctx.strokeStyle = tok('--canvas-seq-active-border');
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 1, 1, stepW - 2, h - 2);
      }

      if (isSkip && inActiveRange) {
        ctx.strokeStyle = tok('--canvas-seq-skip-cross');
        ctx.lineWidth = 1;
        const sx = x + stepW / 2;
        ctx.beginPath();
        ctx.moveTo(sx - 4, midY - 4);
        ctx.lineTo(sx + 4, midY + 4);
        ctx.moveTo(sx + 4, midY - 4);
        ctx.lineTo(sx - 4, midY + 4);
        ctx.stroke();
      }
    }

    if (this.activeStep >= 0 && this.activeStep < this.seqLength) {
      ctx.fillStyle = tok('--canvas-seq-badge-bg');
      const label = `Step ${this.activeStep + 1}`;
      const tw = ctx.measureText(label).width + 18;
      ctx.fillRect(w - tw - 4, 2, tw, 14);
      ctx.fillStyle = tok('--canvas-seq-active-fg');
      ctx.beginPath();
      ctx.moveTo(w - tw, 5);
      ctx.lineTo(w - tw, 12);
      ctx.lineTo(w - tw + 5, 8.5);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 8px "Share Tech Mono", monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(label, w - 6, 4);
    }
  };
})();
