/**
 * @purpose Arpeggiator engine lifecycle (initArpEngine, _arpKillAllNotes)
 * extracted from bridge-engines-arp.js.
 */

(function() {
    if (typeof DualMidiBridge === 'undefined') {
        const Logger = globalThis.Logger || console;
        Logger.warn('[Engines-Arp] DualMidiBridge not found — deferring...');
        return;
    }

    /** Initialize the arpeggiator engine. Call once. */
    DualMidiBridge.prototype.initArpEngine = function() {
        if (this._arpEngine) {return;}
        const self = this;
        this._arpEngine = {
            heldNotes: [],
            running: false,
            stepIndex: 0,
            timerId: null,
            currentDirection: 1,
            pattern: null,
            patternIndex: -1,

            isRunning: function() {
                return this.running;
            },

            addHeldNote: function(note, velocity) {
                if (!self._isSimulatorMode()) {return;}
                for (let i = 0; i < this.heldNotes.length; i++) {
                    if (this.heldNotes[i].note === note) {return;}
                }
                this.heldNotes.push({ note: note, velocity: velocity });
                this.heldNotes.sort(function(a, b) { return a.note - b.note; });
                if (!this.running && self.parameterCache['arp_enable'] > 0.5) {
                    this.start();
                }
            },

            removeHeldNote: function(note) {
                for (let i = 0; i < this.heldNotes.length; i++) {
                    if (this.heldNotes[i].note === note) {
                        this.heldNotes.splice(i, 1);
                        break;
                    }
                }
                if (this.heldNotes.length === 0) {
                    this.stop();
                }
            },

            start: function() {
                if (!self._isSimulatorMode()) {return;}
                if (this.running || this.heldNotes.length === 0) {return;}
                this.running = true;
                this.stepIndex = 0;
                this.currentDirection = 1;
                const bpm = 20 + (self.parameterCache['arp_rate'] || 0.5) * 220;
                const rawClockDiv = self.parameterCache['arp_clock_divider'] !== undefined ? self.parameterCache['arp_clock_divider'] : 0;
                const clockIdx = Math.max(0, Math.min(12, Math.round(rawClockDiv * 12)));
                const stepsPerBeat = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0, 16.0, 24.0][clockIdx] || 1.0;
                let intervalMs = (60000 / bpm) / stepsPerBeat;
                intervalMs = Math.max(20, Math.min(5000, intervalMs));
                this.intervalMs = intervalMs;

                this.timerId = setInterval(function() {
                    self._arpStep(self);
                }, intervalMs);
                const Logger = globalThis.Logger || console;
                Logger.log('[ArpEngine] Started at', Math.round(bpm), 'BPM, steps/beat', stepsPerBeat, 'interval', Math.round(intervalMs) + 'ms');
            },

            stop: function() {
                if (!this.running) {return;}
                this.running = false;
                if (this.timerId) {
                    clearInterval(this.timerId);
                    this.timerId = null;
                }
                self._arpKillAllNotes();
                const Logger = globalThis.Logger || console;
                Logger.log('[ArpEngine] Stopped');
            },

            updateTimer: function() {
                if (!this.running || !self._isSimulatorMode()) {return;}
                const bpm = 20 + (self.parameterCache['arp_rate'] || 0.5) * 220;
                const rawClockDiv = self.parameterCache['arp_clock_divider'] !== undefined ? self.parameterCache['arp_clock_divider'] : 0;
                const clockIdx = Math.max(0, Math.min(12, Math.round(rawClockDiv * 12)));
                const stepsPerBeat = [0.25, 0.5, 0.75, 1.0, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0, 12.0, 16.0, 24.0][clockIdx] || 1.0;
                let intervalMs = (60000 / bpm) / stepsPerBeat;
                intervalMs = Math.max(20, Math.min(5000, intervalMs));

                if (Math.abs(intervalMs - this.intervalMs) > 2) {
                    this.intervalMs = intervalMs;
                    clearInterval(this.timerId);
                    this.timerId = setInterval(function() {
                        self._arpStep(self);
                    }, intervalMs);
                    const Logger = globalThis.Logger || console;
                    Logger.log('[ArpEngine] Updated interval to', Math.round(intervalMs) + 'ms');
                }
            },

            setHeldNotes: function(notes) {
                if (!self._isSimulatorMode()) {return;}
                this.heldNotes = notes;
                if (this.heldNotes.length > 0 && !this.running) {
                    this.start();
                } else if (this.heldNotes.length === 0 && this.running) {
                    this.stop();
                }
            }
        };

        this._arpActiveNotes = [];
        this._arpNoteOffTimers = {};
    };

    /** Kill all currently active arp-generated notes */
    DualMidiBridge.prototype._arpKillAllNotes = function() {
        for (let i = 0; i < this._arpActiveNotes.length; i++) {
            this.pianoNoteOff(this._arpActiveNotes[i]);
        }
        this._arpActiveNotes = [];
        if (this._arpNoteOffTimers) {
            for (const key in this._arpNoteOffTimers) {
                clearTimeout(this._arpNoteOffTimers[key]);
            }
            this._arpNoteOffTimers = {};
        }
    };
})();
