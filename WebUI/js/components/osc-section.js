/**
 * @component OscSection
 * @purpose Web Component para el módulo Oscillators del control-grid
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = '<div class="module" id="osc-section" style="flex:3.5"></div>';

    class OscSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }
        }
    }
    customElements.define('osc-section', OscSection);
})();
