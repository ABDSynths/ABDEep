/**
 * @component PolySection
 * @purpose Web Component para el módulo Poly del control-grid
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = '<div class="module" id="poly-section" style="flex:1.2"></div>';

    class PolySection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }
        }
    }
    customElements.define('poly-section', PolySection);
})();
