/**
 * @component KeyboardSection
 * @purpose Web Component para la franja inferior: PORTA izquierda, ruedas + octava + teclado canónico al centro, VOLUME derecha.
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const TUNE_SVG = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><line x1="2" y1="4" x2="14" y2="4"/><line x1="2" y1="8" x2="14" y2="8"/><line x1="2" y1="12" x2="14" y2="12"/><circle cx="6" cy="4" r="1.6" fill="var(--color-panel-bg,currentColor)"/><circle cx="10" cy="8" r="1.6" fill="var(--color-panel-bg,currentColor)"/><circle cx="6" cy="12" r="1.6" fill="var(--color-panel-bg,currentColor)"/></svg>';

    const template = `
        <div class="keyboard-container">
            <div class="performance-left-cheek performance-matrix-panel">
                <div class="ctrl-unit" data-param="global_portamento">
                    <span class="label text-xs text-dim">Porta</span>
                    <div class="knob-ring"><div class="knob-pointer"></div></div>
                </div>
                <div class="cheek-actions-row">
                    <button type="button" class="btn btn-xs btn-outline edit-panel-btn is-icon-btn" id="porta-edit-btn" data-accent="blue" aria-label="Open Portamento / Glide settings" data-ctrl-tooltip="Open Portamento / Glide settings">${TUNE_SVG}</button>
                </div>
            </div>

            <div class="kbd-wheels-panel" aria-label="Pitch Bend, Modulation and Octave Controls">
                <div id="pitch-wheel-container"></div>
                <div id="mod-wheel-container"></div>
                <div class="kbd-octave-controls">
                    <button type="button" id="oct-up" class="kbd-octave-btn no-btn-style" title="Octave Up (Up Arrow)">
                        <span>OCT +</span>
                        <div class="kbd-octave-led" id="led-up"></div>
                    </button>
                    <button type="button" id="oct-down" class="kbd-octave-btn no-btn-style" title="Octave Down (Down Arrow)">
                        <span>OCT -</span>
                        <div class="kbd-octave-led" id="led-down"></div>
                    </button>
                </div>
            </div>

            <canvas class="chord-display-canvas" style="width:100%;height:48px;border:1px solid var(--border-dim);border-radius:var(--radius-xs);background:var(--bg-deepest);margin:2px 0"></canvas>
            <div id="piano-keyboard"></div>

            <div class="performance-right-cheek performance-matrix-panel">
                <div class="ctrl-unit" data-param="global_volume">
                    <span class="label text-xs text-dim">Volume</span>
                    <div class="knob-ring"><div class="knob-pointer"></div></div>
                </div>
            </div>
        </div>
    `;

    class KeyboardSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
                if (typeof window.initKnobs === 'function') {
                    window.initKnobs();
                }
            }
        }
    }
    customElements.define('keyboard-section', KeyboardSection);
})();
