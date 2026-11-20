// Render helpers (Single Patch mode + dispatcher) for CalibrationLabPage Round-Trip tab.

CalibrationLabPage.prototype.renderRoundTripTab = function (store) {
  const state = store.getState();
  const mode = this._roundTripMode === 'ab' ? 'ab' : 'single';

  const modeSwitchHtml = `
    <div class="cal-rt-mode" role="group" aria-label="Round-Trip mode">
      <button id="rt-mode-single" class="cal-rt-mode-btn${mode === 'single' ? ' active' : ''}" type="button">Single Patch</button>
      <button id="rt-mode-ab" class="cal-rt-mode-btn${mode === 'ab' ? ' active' : ''}" type="button">A/B Compare</button>
    </div>
  `;

  if (mode === 'ab') {
    return this._renderRTABTab(store, state, modeSwitchHtml);
  }
  return this._renderRTSingleTab(store, state, modeSwitchHtml);
};

CalibrationLabPage.prototype._renderRTSingleTab = function (store, state, modeSwitchHtml) {
  const report = this._roundTripReport || null;
  const hideExact = !!this._roundTripHideExact;

  let summaryHtml = '';
  let tableHtml = '';

  if (report) {
    const passed = report.mismatches === 0;
    const statusText = passed ? 'PASS' : 'FAIL';
    const statusColor = passed ? 'var(--color-success)' : 'var(--color-danger)';

    summaryHtml = `
      <div class="cal-rt-summary">
        <span class="cal-rt-status" style="--cal-rt-status-color: ${statusColor};">${statusText}</span>
        <span class="cal-rt-summary-count">Exact: <strong>${report.exactMatches}</strong></span>
        <span class="cal-rt-summary-count">Tolerated: <strong>${report.withinTolerance}</strong></span>
        <span class="cal-rt-summary-count">Mismatch: <strong class="cal-mismatch-count" style="--cal-mismatch-color: ${report.mismatches > 0 ? 'var(--color-danger)' : 'inherit'};">${report.mismatches}</strong></span>
        <span class="cal-rt-summary-count">Alias: <strong>${report.aliasSharedCount}</strong></span>
        <span class="cal-rt-summary-count">Name: <strong>${report.nameBytesCount}</strong></span>
        <span class="cal-rt-summary-count">Special: <strong>${report.specialCaseCount}</strong></span>
      </div>
    `;

    let filtered = report.entries;
    if (hideExact) {
      filtered = filtered.filter(e => e.classification !== 'exact');
    }

    const headers = ['Offset', 'Param IDs', 'Original Raw', 'Normalized', 'Rebuilt Raw', 'Delta', 'Classification'];
    const rowsHtml = filtered.map(e => {
      const clsMap = {
        'exact': '',
        'within-tolerance': 'is-delta',
        'alias-shared': '',
        'name-byte': '',
        'special-case': '',
        'mismatch': 'is-changed',
      };
      const rowCls = clsMap[e.classification] || '';

      const classificationColor = {
        'exact': 'var(--color-success)',
        'within-tolerance': 'var(--color-gold)',
        'alias-shared': 'var(--accent-teal)',
        'name-byte': 'var(--color-info)',
        'special-case': 'var(--text-faint)',
        'mismatch': 'var(--color-danger)',
      };

      return `
        <tr class="${rowCls}">
          <td class="mono">${e.byteOffset}</td>
          <td class="mono cal-rt-table-param">${escapeHtml(e.paramIds.join(', ') || '—')}</td>
          <td class="mono">${e.rawOriginal}</td>
          <td class="mono">${fmt(e.semanticNormalized, 4)}</td>
          <td class="mono">${e.rawRebuilt}</td>
          <td class="mono${e.delta > 0 ? ' is-delta' : ''}">${e.delta}</td>
          <td><span class="cal-rt-classification${e.classification === 'mismatch' ? ' mismatch' : ''}" style="--cal-rt-class-color: ${classificationColor[e.classification] || 'inherit'};">${e.classification}</span></td>
        </tr>
      `;
    }).join('');

    tableHtml = renderRowsTable(headers, rowsHtml);
  }

  const patchAName = escapeHtml(state.selectedPatchA?.name || 'none');

  return `
    <div class="cal-roundtrip-tab">
      <h4 class="cal-rt-title">3-Layer Round-Trip Validator</h4>
      <p class="cal-rt-desc">
        Validates that raw bytes → semantic normalized → engine state → rebuilt raw bytes produce an identical or tolerable result.
      </p>

      <div class="cal-rt-actions">
        ${modeSwitchHtml}
        <button id="rt-load-a" class="manager-btn" type="button">Load from Patch A</button>
        <button id="rt-load-b" class="manager-btn" type="button">Load from Patch B</button>
        <button id="rt-run" class="manager-btn btn-solid" type="button">Run RoundTrip</button>
        <label class="cal-inline ml-8">
          <input id="rt-hide-exact" type="checkbox" ${hideExact ? 'checked' : ''} />
          <span>Hide exact matches</span>
        </label>
      </div>

      <div class="cal-rt-source">
        Source patch: <strong class="cal-rt-source-name">${patchAName}</strong>
        <span id="rt-source-info" class="cal-rt-source-info"></span>
      </div>

      ${summaryHtml}
      ${tableHtml}
    </div>
  `;
};
