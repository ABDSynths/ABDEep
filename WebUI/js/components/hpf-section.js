/**
 * @component HpfSection
 * @purpose Web Component para el módulo HPF del control-grid
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = '<div class="module" id="hpf-section" style="flex:1.1"></div>';

    class HpfSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }
        }
    }
    customElements.define('hpf-section', HpfSection);
})();
