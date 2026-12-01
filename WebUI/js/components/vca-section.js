/**
 * @component VcaSection
 * @purpose Web Component para el módulo VCA del control-grid
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = '<div class="module" id="vca-section" style="flex:1.5"></div>';

    class VcaSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }
        }
    }
    customElements.define('vca-section', VcaSection);
})();
