/**
 * @purpose ParameterStore transaccional (Fase 2, plan v3.2 §2.1/§6).
 */
(function (root, factory) {
    const api = factory(root);
    if (typeof module === 'object' && module.exports) { module.exports = api; }
    if (typeof window !== 'undefined') {
        window.ParameterStore = api.ParameterStore;
        window.ParameterStoreModule = api;
    } else if (root) {
        root.ParameterStore = api.ParameterStore;
        root.ParameterStoreModule = api;
    }
})(typeof self !== 'undefined' ? self : globalThis, function (root) {
    'use strict';

    const resolveMod = (name) => {
        if (root && root[name]) { return root[name]; }
        if (typeof window !== 'undefined' && window[name]) { return window[name]; }
        if (typeof globalThis !== 'undefined' && globalThis[name]) { return globalThis[name]; }
        return null;
    };

    const txMod = resolveMod('_ParameterStoreTx');
    const opsMod = resolveMod('_ParameterStoreOps');
    if (!txMod || !opsMod) {
        throw new Error('parameter_store.js requires _ParameterStoreTx and _ParameterStoreOps');
    }

    const { TRANSACTION_TTL_MS, TX_STATES, TRANSPORT_STATUS, ROLLBACK_KINDS, MAX_DIFFS, PendingTransaction } = txMod;

    class ParameterStore {
        constructor(opts) {
            opts = opts || {};
            this.ttlMs = opts.ttlMs !== undefined ? opts.ttlMs : TRANSACTION_TTL_MS;
            this.timeoutPolicy = opts.timeoutPolicy === 'mark_only' ? 'mark_only' : 'rollback';
            this._now = (typeof opts.now === 'function') ? opts.now : function () { return Date.now(); };

            this._transactions = new Map();
            this._byParameter = new Map();
            this._committed = new Map();
            this._revisions = new Map();
            this._status = new Map();
            this._listeners = [];
            this._patchLoad = null;
            this._storageBackups = new Map();
            this._comparisonMode = !!opts.comparisonMode;
            this._diffs = [];
        }

        subscribe(cb) {
            if (typeof cb !== 'function') { return function () {}; }
            this._listeners.push(cb);
            return () => {
                const i = this._listeners.indexOf(cb);
                if (i !== -1) { this._listeners.splice(i, 1); }
            };
        }

        _emit(evt) {
            for (const cb of this._listeners) {
                try { cb(evt); } catch (e) { /* listener errors ignored */ }
            }
        }

        _setStatus(parameterId, status) {
            this._status.set(parameterId, status);
            this._emit({ type: 'transportStatus', parameterId: parameterId, transportStatus: status });
        }

        getTransportStatus(parameterId) {
            return this._status.get(parameterId) || 'synced';
        }

        beginTransaction(opts) {
            if (!opts || !opts.parameterId) { throw new Error('[ParameterStore] beginTransaction requiere parameterId'); }
            const parameterId = opts.parameterId;
            const now = this._now();
            const prevTxId = this._byParameter.get(parameterId);
            if (prevTxId) {
                const prev = this._transactions.get(prevTxId);
                if (prev && prev.isPending()) {
                    prev.state = 'superseded';
                    this._emit({ type: 'superseded', tx: prev, parameterId: parameterId });
                }
                this._byParameter.delete(parameterId);
            }
            const revision = (this._revisions.get(parameterId) || 0) + 1;
            this._revisions.set(parameterId, revision);
            const tx = new PendingTransaction({
                parameterId: parameterId,
                originId: opts.originId || 'ui',
                revision: revision,
                expectedRawValue: opts.expectedRawValue !== undefined ? opts.expectedRawValue : null,
                normalizedValue: opts.normalizedValue,
                ttlMs: opts.ttlMs !== undefined ? opts.ttlMs : this.ttlMs,
                createdAt: now,
            });
            this._transactions.set(tx.transactionId, tx);
            this._byParameter.set(parameterId, tx.transactionId);
            this._setStatus(parameterId, 'pending');
            this._emit({ type: 'begin', tx: tx, parameterId: parameterId });
            return tx;
        }

        confirm(transactionId) {
            const tx = this._transactions.get(transactionId);
            if (!tx || !tx.isPending()) { return null; }
            tx.state = 'confirmed';
            this._byParameter.delete(tx.parameterId);
            this._committed.set(tx.parameterId, { value: tx.normalizedValue, revision: tx.revision });
            this._setStatus(tx.parameterId, 'confirmed');
            this._emit({ type: 'confirmed', tx: tx, parameterId: tx.parameterId });
            return tx;
        }

        setComparisonMode(enabled) {
            this._comparisonMode = !!enabled;
            return this._comparisonMode;
        }

        isComparisonMode() { return this._comparisonMode; }

        recordComparison(entry) {
            if (!this._comparisonMode) { return null; }
            const legacy = entry.legacy;
            const value = entry.value;
            const difference = value - legacy;
            const classification = this._classifyDiff(legacy, value, difference);
            const diff = {
                parameterId: entry.parameterId,
                legacy: legacy,
                value: value,
                difference: difference,
                classification: classification,
                timestamp: this._now(),
            };
            this._diffs.push(diff);
            if (this._diffs.length > MAX_DIFFS) { this._diffs.shift(); }
            this._emit({ type: 'comparison', diff: diff });
            return diff;
        }

        _classifyDiff(legacy, value, difference) {
            if (Math.abs(difference) < 1e-9) { return 'identical'; }
            if (Math.abs(difference) <= (0.5 / 255.0)) { return 'quantization'; }
            return 'divergence';
        }

        getDiffs() { return this._diffs.slice(); }
        clearDiffs() { this._diffs = []; }

        inspect() {
            const transactions = [];
            for (const tx of this._transactions.values()) { transactions.push(tx.toJSON()); }
            const committed = {};
            for (const [k, v] of this._committed.entries()) { committed[k] = v; }
            const transportStatus = {};
            for (const [k, v] of this._status.entries()) { transportStatus[k] = v; }
            return {
                ttlMs: this.ttlMs,
                timeoutPolicy: this.timeoutPolicy,
                comparisonMode: this._comparisonMode,
                transactionCount: transactions.length,
                transactions: transactions,
                committed: committed,
                transportStatus: transportStatus,
                diffs: this._diffs.slice(),
                patchLoadActive: !!(this._patchLoad && this._patchLoad.active),
                storageBackups: [...this._storageBackups.keys()],
            };
        }

        reset() {
            this._transactions.clear();
            this._byParameter.clear();
            this._committed.clear();
            this._revisions.clear();
            this._status.clear();
            this._diffs = [];
            this._patchLoad = null;
            this._storageBackups.clear();
        }
    }

    opsMod.installParameterStoreOps(ParameterStore, ROLLBACK_KINDS);

    return {
        ParameterStore: ParameterStore,
        PendingTransaction: PendingTransaction,
        TRANSACTION_TTL_MS: TRANSACTION_TTL_MS,
        TX_STATES: TX_STATES,
        TRANSPORT_STATUS: TRANSPORT_STATUS,
        ROLLBACK_KINDS: ROLLBACK_KINDS,
    };
});
