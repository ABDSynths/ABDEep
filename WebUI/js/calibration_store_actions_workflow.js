/**
 * @purpose Calibration Store Workflow & Report Actions extracted from calibration_store_actions.js.
 */

(function () {
  'use strict';

  const workflowActions = {
    startWorkflowSession: function (api_, ctx, runId) {
      const targetRunId = runId || ctx.state.bankRunId;
      ctx.setState({
        workflowSession: {
          runId: targetRunId,
          currentIndex: 0,
          startedAt: nowIso(),
          completedAt: null,
          itemStatuses: {},
          itemNotes: {},
        },
      });
    },

    selectWorkflowIndex: function (api_, ctx, index) {
      const max = Math.max(0, ctx.state.bankRunItems.length - 1);
      const safe = Math.max(0, Math.min(max, Number(index) || 0));
      ctx.setState({ workflowSession: { ...ctx.state.workflowSession, currentIndex: safe } });
    },

    nextWorkflowItem: function (api, ctx) {
      const next = ctx.state.workflowSession.currentIndex + 1;
      if (next < ctx.state.bankRunItems.length) { api.selectWorkflowIndex(next); }
    },

    prevWorkflowItem: function (api, ctx) {
      const prev = ctx.state.workflowSession.currentIndex - 1;
      if (prev >= 0) { api.selectWorkflowIndex(prev); }
    },

    markWorkflowItemStatus: function (api_, ctx, index, status) {
      const VALID = ['pass', 'review', 'fail', 'skip', 'pending'];
      if (VALID.indexOf(status) === -1) { return; }
      const newStatuses = {
        ...ctx.state.workflowSession.itemStatuses,
        [String(index)]: status,
      };
      const newItems = ctx.state.bankRunItems.map(function (item) {
        return item.index === index ? { ...item, status: status } : item;
      });
      ctx.setState({
        bankRunItems: newItems,
        workflowSession: { ...ctx.state.workflowSession, itemStatuses: newStatuses },
      });
    },

    setWorkflowItemNotes: function (api_, ctx, index, notes) {
      const noteStr = String(notes || '');
      const newNotes = {
        ...ctx.state.workflowSession.itemNotes,
        [String(index)]: noteStr,
      };
      const newItems = ctx.state.bankRunItems.map(function (item) {
        return item.index === index ? { ...item, notes: noteStr } : item;
      });
      ctx.setState({
        bankRunItems: newItems,
        workflowSession: { ...ctx.state.workflowSession, itemNotes: newNotes },
      });
    },

    getCurrentWorkflowItem: function (api_, ctx) {
      return getCurrentWorkflowItem(ctx.state);
    },

    getWorkflowProgress: function (api_, ctx) {
      return buildWorkflowProgress(ctx.state);
    },

    getWorkflowReportSnapshot: function (api_, ctx) {
      return buildWorkflowReportSnapshot(ctx.state);
    },

    buildReportRows: function (api_, ctx) {
      const snap = buildWorkflowReportSnapshot(ctx.state);
      return buildReportRows(snap);
    },
  };

  if (typeof window !== 'undefined') {
    window._calStoreWorkflowActions = workflowActions;
  }
  if (typeof global !== 'undefined') {
    global._calStoreWorkflowActions = workflowActions;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis._calStoreWorkflowActions = workflowActions;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { _calStoreWorkflowActions: workflowActions };
  }
})();
