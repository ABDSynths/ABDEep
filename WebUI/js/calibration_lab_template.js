/**
 * @purpose Calibration Lab modal HTML template.
 * Extracted from calibration_lab_page.js template() method.
 * Returns the full modal HTML string for the CalibrationLabPage custom element.
 */

window._getCalibrationLabTemplate = function() {
    return `
      <div class="modal-backdrop hidden" id="cal-modal-backdrop">
        <div class="modal cal-modal-wide flex-col">
          <div class="modal-header">
            <h2>Calibration Lab</h2>
            <div class="cal-header-actions">
              <button id="cal-export-json-btn" class="manager-btn" type="button" title="Export session as JSON"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 2h5l3 3v9H4z"/><path d="M9 2v3h3"/></svg> JSON</button>
              <button id="cal-export-csv-btn" class="manager-btn" type="button" title="Export run as CSV"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="2" y="2" width="12" height="12" rx="1"/><line x1="5" y1="11" x2="5" y2="8"/><line x1="8" y1="11" x2="8" y2="5"/><line x1="11" y1="11" x2="11" y2="7"/></svg> CSV</button>
              <button id="cal-export-pdf-btn" class="manager-btn" type="button" title="Export report as PDF"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M4 2h5l3 3v9H4z"/><line x1="6" y1="8" x2="10" y2="8"/><line x1="6" y1="11" x2="10" y2="11"/></svg> PDF</button>
              <button id="cal-export-syx-btn" class="manager-btn" type="button" title="Export current patch .syx"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><path d="M3 2h8l2 2v10H3z"/><rect x="5" y="9" width="6" height="5"/><line x1="6" y1="2" x2="6" y2="5"/></svg> .SYX</button>
              <span id="cal-export-feedback" class="cal-export-feedback"></span>
            </div>
            <div class="close-btn" id="cal-close-btn">&times;</div>
          </div>
          <div class="modal-body cal-modal-body">

            <!-- Left: compare pane -->
            <section class="cal-page cal-page-flex">
              <div class="cal-header">
                <div>
                  <h2 class="cal-title cal-title-hidden">Calibration Lab</h2>
                  <div class="cal-subtitle">Raw / Semantic / PatchDiff / Engine / Effective</div>
                </div>

                <div class="cal-toolbar">
                  <label class="cal-inline">
                    <span>Voice</span>
                    <select id="cal-voice-select" class="modal-select">
                      ${Array.from({ length: 12 }).map((_, i) => `<option value="${i}">Voice ${i + 1}</option>`).join('')}
                    </select>
                  </label>

                  <button id="cal-refresh-btn" class="manager-btn btn-solid" type="button">Refresh</button>
                </div>
              </div>

              <div id="cal-picker-mount"></div>

              <div class="cal-status-row">
                <span id="cal-status-text" class="cal-status">Idle</span>
              </div>

              <div class="cal-tabs">
                <button class="cal-tab active" data-cal-tab="patchdiff" type="button">PatchDiff</button>
                <button class="cal-tab" data-cal-tab="raw" type="button">Raw</button>
                <button class="cal-tab" data-cal-tab="semantic" type="button">Semantic</button>
                <button class="cal-tab" data-cal-tab="engine" type="button">Engine</button>
                <button class="cal-tab" data-cal-tab="effective" type="button">Effective</button>
                <button class="cal-tab" data-cal-tab="audio-ab" type="button">Audio A/B</button>
                <button class="cal-tab" data-cal-tab="roundtrip" type="button">RoundTrip</button>
                <button class="cal-tab" data-cal-tab="live" type="button">Live</button>
              </div>

              <div class="cal-filters cal-filters-mb">
                <label class="cal-inline">
                  <input id="cal-filter-diff" type="checkbox" />
                  <span>Only differences</span>
                </label>
                <label class="cal-inline">
                  <input id="cal-filter-critical" type="checkbox" />
                  <span>Only critical</span>
                </label>
                <label class="cal-inline">
                  <input id="cal-filter-aliases" type="checkbox" />
                  <span>Only aliases</span>
                </label>
                <input id="cal-search-input" class="modal-input" type="text" placeholder="Search paramId / offset" />
              </div>

              <div id="cal-summary-mount"></div>

              <div id="cal-panel" class="cal-panel cal-panel-flex"></div>
            </section>

            <!-- Right: Bank Run + Workflow pane -->
            <aside class="cal-side-pane">
              <!-- CL-08: Stratified Bank Run -->
              <div class="cal-run-section">
                <div class="cal-run-header" id="cal-run-toggle">
                  <span class="cal-run-title"><svg class="ui-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4"/></svg> Stratified Bank Run</span>
                  <span class="cal-run-toggle-icon" id="cal-run-icon">▶</span>
                </div>
                <div id="cal-run-controls" class="cal-run-controls hidden">
                  <div class="cal-run-field">
                    <label class="cal-run-label">Sample size</label>
                    <input id="cal-run-size" type="number" class="modal-input cal-input-w64" value="24" min="1" max="128" />
                  </div>
                  <div class="cal-run-field">
                    <label class="cal-run-label">Seed</label>
                    <input id="cal-run-seed" type="number" class="modal-input cal-input-w64" value="42" min="0" />
                  </div>
                  <div class="cal-run-field">
                    <label class="cal-run-label">Category filter</label>
                    <input id="cal-run-category" type="text" class="modal-input cal-input-full" placeholder="e.g. bass" />
                  </div>
                  <div class="cal-run-field">
                    <label class="cal-inline">
                      <input id="cal-run-favonly" type="checkbox" />
                      <span>Favorites only</span>
                    </label>
                  </div>
                  <div class="cal-run-field">
                    <label class="cal-inline">
                      <input id="cal-run-critical" type="checkbox" />
                      <span>Critical only</span>
                    </label>
                  </div>
                  <button id="cal-run-generate" class="manager-btn btn-solid cal-btn-full" type="button">Generate Run</button>
                  <button id="cal-run-clear" class="manager-btn cal-btn-full" type="button">Clear Run</button>
                </div>
              </div>

              <!-- CL-08d: Run results list -->
              <div id="cal-run-list-mount" class="cal-run-list-mount"></div>

              <!-- CL-09: Workflow Drawer -->
              <div id="cal-workflow-mount" class="cal-workflow-mount"></div>
            </aside>

          </div>
        </div>
      </div>
    `;
};
