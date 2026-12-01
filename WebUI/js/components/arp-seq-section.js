/**
 * @component ArpSeqSection
 * @purpose Web Component para el módulo Arp/Seq del control-grid
 * @classification UI Component
 * @complexity Low
 */
(function() {
    const template = '<div class="module" id="arp-section" style="flex:1.5"></div>';

    class ArpSeqSection extends HTMLElement {
        connectedCallback() {
            if (this.children.length === 0) {
                this.innerHTML = template;
            }
        }
    }
    customElements.define('arp-seq-section', ArpSeqSection);
})();
