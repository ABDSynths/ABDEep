/**
 * @purpose Arpeggiator engine step & pattern resolution for DualMidiBridge.
 * Lifecycle methods (initArpEngine, _arpKillAllNotes) -> bridge-engines-arp-lifecycle.js
 */

(function() {
    if (typeof DualMidiBridge === 'undefined') {
        const Logger = globalThis.Logger || console;
        Logger.warn('[Engines-Arp] DualMidiBridge not found — deferring...');
        return;
    }

    /** Pone el patrón de 32 pasos que el arpegiador va a recitar. */
    DualMidiBridge.prototype.setArpPattern = function(steps) {
        if (!this._arpEngine) {return;}
        const norm = (typeof window._arpNormalizePattern === 'function')
            ? window._arpNormalizePattern(steps)
            : (Array.isArray(steps) ? steps.map(Boolean) : null);
        this._arpEngine.pattern = norm;
        if (norm) {
            this._arpEngine.stepIndex = 0;
        }
        const Logger = globalThis.Logger || console;
        if (norm) {
            const on = norm.reduce(function(a, b) {return a + (b ? 1 : 0);}, 0);
            Logger.log('[ArpEngine] Pattern set:', on + '/' + norm.length, 'steps on');
        }
    };

    /** Resuelve el índice del selector `arp_pattern` (0=None, 1..32 Preset, 33..64 User). */
    DualMidiBridge.prototype.resolveArpPattern = function(index) {
        const Logger = globalThis.Logger || console;

        if (index === 0) {
            this.setArpPattern(null);
            return null;
        }

        let steps = null;
        try {
            const presets = (typeof globalThis.loadUserArpPresets === 'function')
                ? globalThis.loadUserArpPresets()
                : [];
            if (Array.isArray(presets)) {
                if (index <= 32) {
                    const builtIn = (typeof globalThis.DEFAULT_ARP_PRESETS === 'function')
                        ? globalThis.DEFAULT_ARP_PRESETS()
                        : (globalThis.DEFAULT_ARP_PRESETS || []);
                    const p = Array.isArray(builtIn) ? builtIn[index - 1] : null;
                    steps = p ? p.steps : null;
                } else {
                    const p = presets[index - 33];
                    steps = p ? p.steps : null;
                }
            }
        } catch (e) {
            Logger.warn('[ArpEngine] Could not resolve pattern', index, e);
        }

        if (!steps) {
            Logger.log('[ArpEngine] Pattern', index, 'has no steps behind it — arpeggios without mask');
        }
        this.setArpPattern(steps);
        return steps;
    };

    /** Internal: called by the arp timer. Generates one step of the arpeggio. */
    DualMidiBridge.prototype._arpStep = function(self) {
        if (!self) {self = this;}
        const engine = self._arpEngine;
        if (!engine || !engine.running) {return;}
        if (!self._isSimulatorMode()) {
            engine.stop();
            return;
        }

        const held = engine.heldNotes;
        if (held.length === 0) {
            engine.stop();
            return;
        }

        const arpMode = Math.round((self.parameterCache['arp_mode'] || 0) * 10);
        const arpOctave = Math.round((self.parameterCache['arp_octave'] || 0) * 3);
        const gateTime = self.parameterCache['arp_gate_time'] || 0.5;
        const velGateMode = Math.round((self.parameterCache['arp_velocity_gate'] || 0) * 2);
        const patternIndex = Math.round((self.parameterCache['arp_pattern'] || 0) * 64);
        const _arpHold = (self.parameterCache['arp_hold'] || 0) > 0.5;
        const _arpKeySync = (self.parameterCache['arp_key_sync'] || 0) > 0.5;

        if (patternIndex !== engine.patternIndex) {
            engine.patternIndex = patternIndex;
            if (typeof self._arpRequestPattern === 'function') {
                self._arpRequestPattern(patternIndex);
            }
        }

        self._arpKillAllNotes();

        const enabledFn = (typeof window._arpStepEnabled === 'function') ? window._arpStepEnabled : _arpStepEnabledFallback;
        if (!enabledFn(engine.pattern, engine.stepIndex)) {
            engine.stepIndex++;
            return;
        }

        const calcFn = (typeof window._arpCalcStep === 'function') ? window._arpCalcStep : _arpCalcStepFallback;
        const result = calcFn(arpMode, engine.stepIndex, held.length, arpOctave);
        let noteIdx = result.noteIdx;
        let octaveOffset = result.octaveOffset;

        // Clamp octava y reiniciar patrón al superar el límite
        if (octaveOffset > Math.min(arpOctave, 4) * 12) {
            engine.stepIndex = 0;
            noteIdx = 0;
            octaveOffset = 0;
        }

        engine.stepIndex++;

        if (noteIdx >= 0 && noteIdx < held.length) {
            const h = held[noteIdx];
            const outNote = h.note + octaveOffset;
            if (outNote >= 0 && outNote <= 127) {
                const velFn = (typeof window._arpVelocityFor === 'function') ? window._arpVelocityFor : _arpVelocityForFallback;
                const stepVelocity = velFn(velGateMode, h.velocity, noteIdx, held.length);
                self._arpActiveNotes.push(outNote);
                self.pianoNoteOn(outNote, stepVelocity);

                if (gateTime < 0.95) {
                    const intervalMs = engine.intervalMs || 200;
                    const offDelay = Math.max(10, Math.round(gateTime * intervalMs));
                    (function(n) {
                        if (self._arpNoteOffTimers[n] !== undefined) {
                            clearTimeout(self._arpNoteOffTimers[n]);
                        }
                        self._arpNoteOffTimers[n] = setTimeout(function() {
                            self.pianoNoteOff(n);
                            delete self._arpNoteOffTimers[n];
                            const idx = self._arpActiveNotes.indexOf(n);
                            if (idx >= 0) {self._arpActiveNotes.splice(idx, 1);}
                        }, offDelay);
                    })(outNote);
                }
            }
        }
    };

    /** Fallback: cálculo de paso si bridge-engines-arp-modes.js no está cargado */
    function _arpCalcStepFallback(mode, stepIndex, heldLength, arpOctave) {
        let idx = stepIndex % heldLength;
        let off = Math.floor(stepIndex / heldLength) * 12;
        const maxOct = Math.min(arpOctave, 4);
        if (off > maxOct * 12) { idx = 0; off = 0; }
        return { noteIdx: idx, octaveOffset: off };
    }

    /** Fallback: máscara de patrón si bridge-engines-arp-modes.js no está cargado. */
    function _arpStepEnabledFallback(pattern, stepIndex) {
        return true;
    }

    /** Fallback: política de velocidad si bridge-engines-arp-modes.js no está cargado. */
    function _arpVelocityForFallback(mode, playedVelocity, noteIdx, heldLength) {
        if (mode === 1) {return Math.max(1, Math.min(127, Math.round(playedVelocity)));}
        return Math.max(1, Math.min(127, Math.round(mode === 2 ? playedVelocity : 100)));
    }
})();
