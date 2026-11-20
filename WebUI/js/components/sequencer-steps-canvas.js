(function() {
  class SequencerStepsCanvas {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.dpr = window.devicePixelRatio || 1;
      this.values = Array(32).fill(0);
      this.raw = Array(32).fill(128);
      this.skip = Array(32).fill(false);
      this.activeStep = -1;
      this.seqLength = 16;
      this._hoverStep = -1;
      this._dragging = false;
      this._dragStep = -1;
      this._onChange = null;

      this._handleDown = (e) => {
        const r = this.canvas.getBoundingClientRect();
        const mx = e.clientX - r.left;
        const my = e.clientY - r.top;
        const step = this._stepFromPos(mx);
        if (step < 0 || step >= this.seqLength) {return;}
        this._dragging = true;
        this._dragStep = step;
        this._updateValue(step, my, r.height);
        this.canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
      };
      this._handleMove = (e) => {
        const r = this.canvas.getBoundingClientRect();
        const mx = e.clientX - r.left;
        const my = e.clientY - r.top;
        this._hoverStep = this._stepFromPos(mx);
        if (this._dragging && this._dragStep >= 0) {
          this._updateValue(this._dragStep, my, r.height);
        }
        this._draw();
      };
      this._handleUp = () => {
        if (this._dragging) {
          this._dragging = false;
          this._dragStep = -1;
        }
      };
      this._handleLeave = () => {
        this._hoverStep = -1;
        if (!this._dragging) {this._draw();}
      };
      this._handleDblClick = (e) => {
        const r = this.canvas.getBoundingClientRect();
        const mx = e.clientX - r.left;
        const step = this._stepFromPos(mx);
        if (step < 0 || step >= this.seqLength) {return;}
        this._setStepValue(step, 0);
        this._fireChange(step);
      };

      canvas.addEventListener('pointerdown', this._handleDown);
      canvas.addEventListener('pointermove', this._handleMove);
      canvas.addEventListener('pointerup', this._handleUp);
      canvas.addEventListener('pointercancel', this._handleUp);
      canvas.addEventListener('mouseleave', this._handleLeave);
      canvas.addEventListener('dblclick', this._handleDblClick);
    }

    syncFromArrays(values, raw) {
      for (let i = 0; i < 32; i++) {
        this.values[i] = (values && values[i] !== undefined) ? values[i] : 0;
        this.raw[i] = (raw && raw[i] !== undefined) ? raw[i] : 128;
        this.skip[i] = this.raw[i] === 0;
      }
      this._draw();
    }

    syncFromValues() {
      const vals = window.seqStepsValues || this.values;
      const raws = window.seqStepsRaw || this.raw;
      this.syncFromArrays(vals, raws);
    }

    setActiveStep(step) {
      this.activeStep = step;
      this._draw();
    }

    setSeqLength(len) {
      this.seqLength = Math.max(1, Math.min(32, len));
      this._draw();
    }

    setOnChange(fn) {
      this._onChange = fn;
    }

    resize() {
      const parent = this.canvas.parentElement;
      const rect = parent.getBoundingClientRect();
      this.w = rect.width;
      this.h = rect.height;
      this.canvas.width = this.w * this.dpr;
      this.canvas.height = this.h * this.dpr;
      this.canvas.style.width = this.w + 'px';
      this.canvas.style.height = this.h + 'px';
      this.ctx.scale(this.dpr, this.dpr);
      this._draw();
    }

    _stepFromPos(mx) {
      if (!this.w) {return -1;}
      const stepW = this.w / 32;
      const s = Math.floor(mx / stepW);
      return (s >= 0 && s < 32) ? s : -1;
    }

    _updateValue(step, my, totalH) {
      const relY = my / totalH;
      const normVal = 1.0 - Math.max(0, Math.min(1, relY));
      const bipolar = Math.round((normVal * 255) - 128);
      const clamped = Math.max(-128, Math.min(127, bipolar));
      const finalVal = Math.abs(clamped) <= 2 ? 0 : clamped;
      this._setStepValue(step, finalVal);
      this._fireChange(step);
    }

    _setStepValue(step, val) {
      this.values[step] = val;
      this.raw[step] = val + 128;
      this.skip[step] = this.raw[step] === 0;
    }

    _fireChange(step) {
      if (this._onChange) {this._onChange(step, this.values[step], this.raw[step]);}
      // Update global arrays for compatibility
      if (window.seqStepsValues) {window.seqStepsValues[step] = this.values[step];}
      if (window.seqStepsRaw) {window.seqStepsRaw[step] = this.raw[step];}
    }
  }

  window.SequencerStepsCanvas = SequencerStepsCanvas;
})();
