(function() {
  const NOTE_NAMES = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];

  if (!window.ChordDisplayCanvas) { return; }

  window.ChordDisplayCanvas.prototype._draw = function() {
    const ctx = this.ctx;
    const w = this.w;
    const h = this.h;
    const dpr = this.dpr;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w * dpr, h * dpr);
    ctx.scale(dpr, dpr);

    if (w < 20 || h < 20) {return;}
    if (!this.wKeyW) {this._initLayout();}

    const tok = function(k) { return typeof window.getThemeToken === 'function' ? window.getThemeToken(k) : 'var(' + k + ')'; };
    const activeSet = {};
    this.activeNotes.forEach(n => { activeSet[n] = true; });

    for (const n of this.whiteKeys) {
      const r = this._whiteKeyRect(n);
      const isActive = activeSet[n];
      const isHover = this._hoverNote === n;
      ctx.fillStyle = isActive
        ? tok('--canvas-chord-white-active')
        : (isHover ? tok('--canvas-chord-white-hover') : tok('--canvas-chord-white'));
      ctx.fillRect(r.x, 1, r.w, r.h - 2);
      ctx.strokeStyle = tok('--canvas-chord-white-stroke');
      ctx.lineWidth = 0.5;
      ctx.strokeRect(r.x, 1, r.w, r.h - 2);

      if (r.w > 14) {
        ctx.fillStyle = isActive ? tok('--text-on-dark') : tok('--canvas-chord-white-label');
        ctx.font = `bold ${Math.min(8, r.w * 0.5)}px "Share Tech Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(NOTE_NAMES[n % 12], r.x + r.w / 2, r.h - 3);
      }
    }

    for (const n of this.blackKeys) {
      const r = this._blackKeyRect(n);
      const isActive = activeSet[n];
      const isHover = this._hoverNote === n;
      ctx.fillStyle = isActive
        ? tok('--canvas-chord-black-active')
        : (isHover ? tok('--canvas-chord-black-hover') : tok('--canvas-chord-black'));
      ctx.fillRect(r.x, 1, r.w, r.h - 2);
      ctx.strokeStyle = tok('--canvas-chord-black-stroke');
      ctx.lineWidth = 0.5;
      ctx.strokeRect(r.x, 1, r.w, r.h - 2);

      if (r.w > 10) {
        ctx.fillStyle = isActive ? tok('--text-on-dark') : tok('--canvas-chord-black-label');
        ctx.font = `bold ${Math.min(7, r.w * 0.5)}px "Share Tech Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(NOTE_NAMES[n % 12], r.x + r.w / 2, r.h - 3);
      }
    }

    if (this.chordLabel) {
      ctx.fillStyle = tok('--canvas-chord-label-bg');
      const tw = ctx.measureText(this.chordLabel).width + 16;
      ctx.fillRect(w / 2 - tw / 2, 2, tw, 16);
      ctx.fillStyle = tok('--canvas-chord-label-fg');
      ctx.font = 'bold 10px "Share Tech Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(this.chordLabel, w / 2, 4);
    }
  };
})();
