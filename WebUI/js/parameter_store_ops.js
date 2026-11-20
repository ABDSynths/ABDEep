/**
 * Operaciones de confirmación por eco, rollback y ciclo patch/storage para ParameterStore.
 */
(function (root, factory) {
    const mod = factory();
    if (typeof module === 'object' && module.exports) { module.exports = mod; }
    if (typeof window !== 'undefined') { window._ParameterStoreOps = mod; }
    if (typeof globalThis !== 'undefined') { globalThis._ParameterStoreOps = mod; }
})(typeof self !== 'undefined' ? self : globalThis, function () {
    'use strict';

    function installParameterStoreOps(ParameterStore, ROLLBACK_KINDS) {
        ParameterStore.prototype.confirmByValue = function (parameterId, rawValue, normalizedValue) {
            const txId = this._byParameter.get(parameterId);
            const tx = txId ? this._transactions.get(txId) : null;
            if (!tx || !tx.isPending()) {
                return { isEcho: false, tx: null };
            }
            if (tx.expectedRawValue !== null && tx.expectedRawValue === rawValue) {
                this.confirm(tx.transactionId);
                return { isEcho: true, tx: tx };
            }
            tx.state = 'superseded';
            this._byParameter.delete(parameterId);
            if (typeof normalizedValue === 'number') {
                this.commitExternal(parameterId, normalizedValue);
            } else {
                this._setStatus(parameterId, 'synced');
            }
            this._emit({ type: 'superseded', tx: tx, parameterId: parameterId, reason: 'hardware_override' });
            return { isEcho: false, tx: tx };
        };

        ParameterStore.prototype.commitExternal = function (parameterId, normalizedValue) {
            const revision = (this._revisions.get(parameterId) || 0) + 1;
            this._revisions.set(parameterId, revision);
            this._committed.set(parameterId, { value: normalizedValue, revision: revision });
            this._setStatus(parameterId, 'synced');
        };

        ParameterStore.prototype.sweep = function (now) {
            now = now !== undefined ? now : this._now();
            const expired = [];
            for (const [parameterId, txId] of [...this._byParameter.entries()]) {
                const tx = this._transactions.get(txId);
                if (tx && tx.isPending() && tx.isExpired(now)) {
                    expired.push({ tx: tx, parameterId: parameterId });
                }
            }
            const results = [];
            for (const { tx } of expired) {
                const restored = this.rollback(tx.transactionId, 'parameter_edit');
                results.push({ tx: tx, committedValue: restored });
            }
            return results;
        };

        ParameterStore.prototype.rollback = function (transactionId, reason) {
            const tx = this._transactions.get(transactionId);
            if (!tx || !tx.isPending()) { return null; }
            if (ROLLBACK_KINDS.indexOf(reason) === -1) {
                throw new Error('[ParameterStore] rollback reason inválido: ' + reason);
            }
            const parameterId = tx.parameterId;
            const committed = this._committed.get(parameterId);
            const restoredValue = committed ? committed.value : null;

            if (reason === 'parameter_edit') {
                tx.state = 'timeout';
                this._byParameter.delete(parameterId);
                this._setStatus(parameterId, 'out_of_sync');
            } else {
                tx.state = 'cancelled';
                this._byParameter.delete(parameterId);
            }

            this._emit({
                type: 'rollback',
                tx: tx,
                parameterId: parameterId,
                reason: reason,
                restoredValue: restoredValue,
                policy: this._describeRollbackPolicy(reason),
            });
            return restoredValue;
        };

        ParameterStore.prototype._describeRollbackPolicy = function (reason) {
            if (reason === 'parameter_edit') {
                return 'restaurar committedValue previo + transportStatus=out_of_sync';
            }
            if (reason === 'patch_load') {
                return 'conservar patch previo + alerta de resincronización';
            }
            return 'restaurar backup original + configuración segura de fábrica';
        };

        ParameterStore.prototype.beginPatchLoad = function (previousPatch) {
            this._patchLoad = { active: true, previousPatch: previousPatch || null };
            this._emit({ type: 'patch_load_begin', patch: previousPatch || null });
        };

        ParameterStore.prototype.confirmPatchLoad = function () {
            const was = this._patchLoad;
            this._patchLoad = null;
            this._emit({ type: 'patch_load_confirm', patch: was ? was.previousPatch : null });
        };

        ParameterStore.prototype.rollbackPatchLoad = function () {
            const was = this._patchLoad;
            this._patchLoad = null;
            if (was && was.active) {
                this._emit({
                    type: 'patch_load_rollback',
                    patch: was.previousPatch,
                    policy: this._describeRollbackPolicy('patch_load'),
                });
            }
            return was ? was.previousPatch : null;
        };

        ParameterStore.prototype.beginLocalStorageMigration = function (key, originalValue) {
            this._storageBackups.set(key, originalValue);
            this._emit({ type: 'storage_begin', key: key });
        };

        ParameterStore.prototype.confirmLocalStorageMigration = function (key) {
            this._storageBackups.delete(key);
            this._emit({ type: 'storage_confirm', key: key });
        };

        ParameterStore.prototype.rollbackLocalStorageMigration = function (key) {
            const backup = this._storageBackups.get(key);
            if (backup !== undefined) {
                this._storageBackups.delete(key);
                this._emit({
                    type: 'storage_rollback',
                    key: key,
                    backup: backup,
                    policy: this._describeRollbackPolicy('localstorage_migration'),
                });
            }
            return backup !== undefined ? backup : null;
        };
    }

    return { installParameterStoreOps: installParameterStoreOps };
});
