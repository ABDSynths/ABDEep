// Tabs & Known Exceptions A/B Compare helpers for CalibrationLabPage Round-Trip tab.

const RT_AB_CLASS_META = {
  'exact_match':     { label: 'EXACT MATCH',     cls: 'cal-rt-ab-exact',     color: 'var(--color-success)' },
  'canonical_match': { label: 'CANONICAL MATCH', cls: 'cal-rt-ab-canonical', color: 'var(--accent-teal)' },
  'semantic_match':  { label: 'SEMANTIC MATCH',  cls: 'cal-rt-ab-semantic',  color: 'var(--color-info)' },
  'known_exception': { label: 'KNOWN EXCEPTION', cls: 'cal-rt-ab-exception', color: 'var(--color-gold)' },
  'no_match':        { label: 'NO MATCH',        cls: 'cal-rt-ab-nomatch',   color: 'var(--color-danger)' },
};

const RT_EX_STORAGE_KEY = 'abdeep.calibration.knownExceptions.v1';
let _rtExCache = null;

function rtExKey(bank, prog) {
  return String(bank).toUpperCase() + '/' + Number(prog);
}

function loadKnownExceptions() {
  if (_rtExCache !== null) { return _rtExCache; }
  let list = [];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(RT_EX_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) { list = parsed; }
      }
    }
  } catch (e) { /* storage no disponible — memoria */ }
  _rtExCache = list;
  return list;
}

function persistKnownExceptions() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(RT_EX_STORAGE_KEY, JSON.stringify(loadKnownExceptions()));
    }
  } catch (e) { /* sin storage — solo memoria */ }
}

function getKnownException(bank, prog) {
  const key = rtExKey(bank, prog);
  return loadKnownExceptions().find((ex) => rtExKey(ex.bank, ex.prog) === key) || null;
}

function addKnownException(bank, prog, reason) {
  const list = loadKnownExceptions();
  const key = rtExKey(bank, prog);
  const existing = list.find((ex) => rtExKey(ex.bank, ex.prog) === key);
  if (existing) {
    if (reason) { existing.reason = reason; }
    persistKnownExceptions();
    return existing;
  }
  const entry = {
    bank: String(bank).toUpperCase(),
    prog: Number(prog),
    reason: reason || '',
    createdAt: new Date().toISOString(),
  };
  list.push(entry);
  persistKnownExceptions();
  return entry;
}

function removeKnownException(bank, prog) {
  const key = rtExKey(bank, prog);
  _rtExCache = loadKnownExceptions().filter((ex) => rtExKey(ex.bank, ex.prog) !== key);
  persistKnownExceptions();
}

function resetKnownExceptions() {
  _rtExCache = [];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(RT_EX_STORAGE_KEY);
    }
  } catch (e) { /* noop */ }
}

function coerceBytes(value) {
  if (!value) { return null; }
  if (typeof value.length === 'number') { return value; }
  const keys = Object.keys(value);
  if (keys.length >= 242 && keys.every((k) => /^\d+$/.test(String(k)))) {
    const out = new Uint8Array(keys.length);
    for (const k of keys) { out[Number(k)] = value[k] & 0xFF; }
    return out;
  }
  return value;
}

function runABCompareReport(patchA, patchB, opts) {
  const RTE = window.RoundTripEquality;
  if (!RTE) { return { error: 'RoundTripEquality not loaded' }; }

  const bytesA = coerceBytes(patchA && patchA.unpackedBytes);
  const bytesB = coerceBytes(patchB && patchB.unpackedBytes);
  const okA = bytesA && typeof bytesA.length === 'number' && bytesA.length >= 242;
  const okB = bytesB && typeof bytesB.length === 'number' && bytesB.length >= 242;
  if (!okA || !okB) { return { error: 'invalid_patch_bytes' }; }

  const registry = window.ParameterRegistry || null;
  const a = bytesA.slice(0, 242);
  const b = bytesB.slice(0, 242);

  const raw = RTE.rawCodecEqual(a, b, { registry });
  const sem = RTE.semanticEqual(a, b, { registry });

  const target = { unpacked: a };
  if (patchA && patchA.bankName && Number.isFinite(patchA.patchIndex)) {
    target.bank = patchA.bankName;
    target.prog = patchA.patchIndex;
  }

  const corpus = [{
    bank: (patchB && patchB.bankName) ? String(patchB.bankName).toUpperCase() : null,
    prog: (patchB && Number.isFinite(patchB.patchIndex)) ? patchB.patchIndex : null,
    unpacked: b,
    packed: RTE.pack8to7(b),
  }];

  const knownExceptions = (opts && opts.knownExceptions) || loadKnownExceptions();
  const cls = RTE.hardwareCanonicalEqual(target, corpus, { registry, knownExceptions });

  return { raw, sem, cls, registryAvailable: !!registry };
}

globalThis.RT_AB_CLASS_META = RT_AB_CLASS_META;
globalThis.runABCompareReport = runABCompareReport;
globalThis.getKnownException = getKnownException;
globalThis.addKnownException = addKnownException;
globalThis.removeKnownException = removeKnownException;
globalThis.resetKnownExceptions = resetKnownExceptions;
