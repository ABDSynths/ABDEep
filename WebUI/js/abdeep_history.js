/**
 * ABDEep -- js/abdeep_history.js
 * Shared HistoryManager-backed Undo/Redo that keeps the legacy window facades.
 */

import { createHistoryManager } from '@abdsynths/shared/utils';

function defaultBridge() {
  return typeof window !== 'undefined' && typeof window.getBridge === 'function' ? window.getBridge() : null;
}

function defaultCapture(bridge) {
  const target = bridge || defaultBridge();
  return target?.parameterCache ? JSON.stringify(target.parameterCache) : null;
}

function defaultRestore(snapshot) {
  const bridge = defaultBridge();
  if (!bridge) { return; }
  if (typeof window !== 'undefined') { window.isHistoryAction = true; }
  try {
    const cache = typeof snapshot === 'string' ? JSON.parse(snapshot) : (snapshot || {});
    for (const [paramId, value] of Object.entries(cache)) {
      bridge.setParameter?.(paramId, value);
      bridge.handleParameterChangeFromBackend?.(paramId, value);
    }
  } catch { /* ignore malformed snapshots */ }
  if (typeof window !== 'undefined') { window.isHistoryAction = false; }
}

export function createAbdeepHistory(options = {}) {
  const maxSteps = Math.max(1, Number(options.maxSteps ?? 50));
  const manager = createHistoryManager({ maxSteps, coalesceMs: options.coalesceMs ?? 350 });
  const capture = options.capture || (() => defaultCapture(options.bridge));
  const restore = options.restore || defaultRestore;
  const undoStack = [];
  const redoStack = [];
  let current = null;
  let detach = null;

  const init = (snapshot) => {
    current = snapshot ?? capture();
    undoStack.length = 0;
    redoStack.length = 0;
    if (current != null) { manager.init(current); }
    return current;
  };

  const record = (label = 'change', coalesceKey = null) => {
    const snapshot = capture();
    if (snapshot == null) { return false; }
    if (current == null) { init(snapshot); return false; }
    const before = manager.getStatus().undoCount;
    if (!manager.push(snapshot, label, { coalesceKey })) { return false; }
    if (manager.getStatus().undoCount > before) {
      undoStack.push(current);
      if (undoStack.length > maxSteps) { undoStack.shift(); }
    }
    redoStack.length = 0;
    current = snapshot;
    return true;
  };

  const undo = () => {
    const result = manager.undo();
    if (!result) { return null; }
    if (current != null) { redoStack.push(current); }
    current = undoStack.pop() ?? result.state;
    restore(result.state);
    return result;
  };

  const redo = () => {
    const result = manager.redo();
    if (!result) { return null; }
    if (current != null) { undoStack.push(current); }
    current = redoStack.pop() ?? result.state;
    restore(result.state);
    return result;
  };

  const attach = () => {
    detach?.();
    const bridge = options.bridge || defaultBridge();
    if (typeof bridge?.onParameterChanged !== 'function') { return () => {}; }
    let timer = null;
    const off = bridge.onParameterChanged(() => {
      if (typeof window !== 'undefined' && window.isHistoryAction) { return; }
      clearTimeout(timer);
      timer = setTimeout(() => record('edit', 'param'), 400);
    });
    detach = () => { clearTimeout(timer); if (typeof off === 'function') { off(); } };
    return detach;
  };

  init();
  return {
    manager, undoStack, redoStack, init, record, undo, redo, attach,
    detach: () => detach?.(),
    capture,
    getStatus: () => manager.getStatus(),
    current: () => current,
  };
}

export function installAbdeepHistoryGlobals(history = createAbdeepHistory()) {
  if (typeof window === 'undefined') { return history; }
  window.abdeepHistory = history;
  window.undoStack = history.undoStack;
  window.redoStack = history.redoStack;
  window.captureParamSnapshot = () => history.capture();
  window.updateHistoryBaseline = () => history.init();
  window.initEditHistory = () => history.attach();
  window.triggerUndo = () => history.undo();
  window.triggerRedo = () => history.redo();
  return history;
}

if (typeof window !== 'undefined' && !globalThis.__ABDEEP_TEST_NO_AUTO_INIT__) {
  installAbdeepHistoryGlobals();
}
