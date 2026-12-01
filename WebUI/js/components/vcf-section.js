/**
 * @component VcfSection
 * @purpose Web Component para el módulo VCF del control-grid
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = '<div class="module" id="vcf-section" style="flex:3.5"></div>';

    class VcfSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }
        }
    }
    customElements.define('vcf-section', VcfSection);
})();
