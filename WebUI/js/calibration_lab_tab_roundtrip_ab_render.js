// Render helper for A/B Compare mode in CalibrationLabPage Round-Trip tab.
/* global getKnownException, RT_AB_CLASS_META */

CalibrationLabPage.prototype._renderRTABTab = function (store, state, modeSwitchHtml) {
  const report = this._abReport || null;
  const patchAName = escapeHtml(state.selectedPatchA?.name || 'none');
  const patchBName = escapeHtml(state.selectedPatchB?.name || 'none');

  let bannerHtml = '';
  let tableHtml = '';
  let factsHtml = '';
  let exceptionsHtml = '';

  const patchB = state.selectedPatchB;
  if (patchB && patchB.bankName && Number.isFinite(patchB.patchIndex)) {
    const existing = getKnownException(patchB.bankName, patchB.patchIndex);
    if (existing) {
      exceptionsHtml = `
        <div class="cal-rt-ab-exceptions">
          <span class="cal-rt-ab-ex-title">Known exception</span>
          <span class="cal-rt-ab-ex-badge" title="${escapeHtml(existing.reason || '')}">${escapeHtml(String(existing.bank))}/${existing.prog}${existing.reason ? ` · ${escapeHtml(existing.reason)}` : ''}</span>
          <button id="rt-ex-remove" class="manager-btn" type="button">Remove exception</button>
        </div>
      `;
    } else {
      exceptionsHtml = `
        <div class="cal-rt-ab-exceptions">
          <span class="cal-rt-ab-ex-title">Register as known exception (Patch B position)</span>
          <input id="rt-ex-reason" class="cal-rt-ex-reason" type="text" placeholder="reason (optional)" maxlength="80" />
          <button id="rt-ex-add" class="manager-btn btn-solid" type="button">Register</button>
        </div>
      `;
    }
  }

  if (report && report.error) {
    bannerHtml = `
      <div class="cal-rt-summary">
        <span class="cal-rt-status" style="--cal-rt-status-color: var(--color-danger);">ERROR</span>
        <span class="cal-rt-summary-count">${escapeHtml(report.error)}</span>
      </div>
    `;
  } else if (report) {
    const meta = RT_AB_CLASS_META[report.cls.best] || RT_AB_CLASS_META['no_match'];
    const best = report.cls.bestMatch;
    const matchPos = best && best.bank != null && best.prog != null
      ? ` · matches B at Bank ${escapeHtml(String(best.bank))} · Prog ${best.prog}`
      : '';

    bannerHtml = `
      <div class="cal-rt-ab-banner ${meta.cls}">
        <span class="cal-rt-ab-class" style="--cal-rt-ab-color: ${meta.color};">${meta.label}</span>
        <span class="cal-rt-ab-reason">${escapeHtml(best ? best.reason : 'no correspondence')}${matchPos}</span>
      </div>
    `;

    const identical = report.raw.mismatches.length === 0;
    const semEqual = report.sem.equal;
    factsHtml = `
      <div class="cal-rt-summary">
        <span class="cal-rt-summary-count">Raw identical: <strong>${identical ? 'yes' : `${242 - report.raw.mismatches.length}/242`}</strong></span>
        <span class="cal-rt-summary-count">Semantic: <strong>${semEqual ? 'equal' : 'different'}</strong></span>
        <span class="cal-rt-summary-count">Re-encode stable: <strong>${report.sem.reencodeStable ? 'yes' : 'no'}</strong></span>
        <span class="cal-rt-summary-count">Registry: <strong>${report.registryAvailable ? 'loaded' : 'NOT loaded (structural only)'}</strong></span>
      </div>
    `;

    if (identical) {
      tableHtml = '<div class="cal-rt-ab-note">Both patches are byte-identical (242/242 bytes).</div>';
    } else if (report.sem.mismatches.length > 0) {
      const headers = ['Offset', 'Param IDs', 'Raw A', 'Raw B', 'Norm A', 'Norm B'];
      const rowsHtml = report.sem.mismatches.map(m => `
        <tr class="is-changed">
          <td class="mono">${m.byteOffset}</td>
          <td class="mono cal-rt-table-param">${escapeHtml(m.paramIds.join(', ') || '—')}</td>
          <td class="mono">${m.rawA}</td>
          <td class="mono">${m.rawB}</td>
          <td class="mono">${fmt(m.normA, 4)}</td>
          <td class="mono">${fmt(m.normB, 4)}</td>
        </tr>
      `).join('');
      tableHtml = renderRowsTable(headers, rowsHtml);
    } else {
      tableHtml = '<div class="cal-rt-ab-note">Bytes differ only in the reserved region (patch name / tail) — parameters are semantically equal.</div>';
    }
  }

  return `
    <div class="cal-roundtrip-tab">
      <h4 class="cal-rt-title">Round-Trip Validator — A/B Compare (Fase 4)</h4>
      <p class="cal-rt-desc">
        Classifies Patch A vs Patch B with RoundTripEquality: exact_match (same bytes, same position),
        canonical_match (same bytes, different position), semantic_match (same parameters within tolerance),
        no_match (parameters differ).
      </p>

      <div class="cal-rt-actions">
        ${modeSwitchHtml}
        <button id="rt-load-a" class="manager-btn" type="button">Load Patch A</button>
        <button id="rt-load-b" class="manager-btn" type="button">Load Patch B</button>
        <button id="rt-run" class="manager-btn btn-solid" type="button">Compare A vs B</button>
      </div>

      <div class="cal-rt-source">
        A: <strong class="cal-rt-source-name">${patchAName}</strong>
        <span class="cal-rt-source-info">B: ${patchBName}</span>
        <span id="rt-source-info" class="cal-rt-source-info"></span>
      </div>

      ${bannerHtml}
      ${factsHtml}
      ${exceptionsHtml}
      ${tableHtml}
    </div>
  `;
};
