/**
 * @component LfoSection
 * @purpose Web Component para el módulo LFO 1 & 2 del control-grid
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = '<div class="module" id="lfo-section" style="flex:1.8"></div>';

    class LfoSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }
        }
    }
    customElements.define('lfo-section', LfoSection);
})();
