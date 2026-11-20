/**
 * Constantes de contrato y PendingTransaction para ParameterStore.
 */
(function (root, factory) {
    const mod = factory();
    if (typeof module === 'object' && module.exports) { module.exports = mod; }
    if (typeof window !== 'undefined') { window._ParameterStoreTx = mod; }
    if (typeof globalThis !== 'undefined') { globalThis._ParameterStoreTx = mod; }
})(typeof self !== 'undefined' ? self : globalThis, function () {
    'use strict';

    const TRANSACTION_TTL_MS = 300;
    const TX_STATES = ['pending', 'confirmed', 'timeout', 'superseded', 'cancelled'];
    const TRANSPORT_STATUS = ['synced', 'pending', 'confirmed', 'out_of_sync'];
    const ROLLBACK_KINDS = ['parameter_edit', 'patch_load', 'localstorage_migration'];
    const MAX_DIFFS = 256;

    let _txSeq = 0;

    class PendingTransaction {
        constructor(opts) {
            _txSeq += 1;
            const createdAt = opts.createdAt !== undefined ? opts.createdAt : Date.now();
            const ttlMs = opts.ttlMs !== undefined ? opts.ttlMs : TRANSACTION_TTL_MS;
            this.transactionId = opts.transactionId || ('tx_' + createdAt.toString(36) + '_' + _txSeq);
            this.parameterId = opts.parameterId;
            this.originId = opts.originId || 'unknown';
            this.revision = opts.revision;
            this.expectedRawValue = opts.expectedRawValue !== undefined ? opts.expectedRawValue : null;
            this.normalizedValue = opts.normalizedValue;
            this.createdAt = createdAt;
            this.expiresAt = createdAt + ttlMs;
            this.state = 'pending';
        }

        isPending() { return this.state === 'pending'; }
        isExpired(now) { return now >= this.expiresAt; }

        toJSON() {
            return {
                transactionId: this.transactionId,
                parameterId: this.parameterId,
                originId: this.originId,
                revision: this.revision,
                expectedRawValue: this.expectedRawValue,
                normalizedValue: this.normalizedValue,
                createdAt: this.createdAt,
                expiresAt: this.expiresAt,
                state: this.state,
            };
        }
    }

    return {
        TRANSACTION_TTL_MS: TRANSACTION_TTL_MS,
        TX_STATES: TX_STATES,
        TRANSPORT_STATUS: TRANSPORT_STATUS,
        ROLLBACK_KINDS: ROLLBACK_KINDS,
        MAX_DIFFS: MAX_DIFFS,
        PendingTransaction: PendingTransaction,
    };
});
