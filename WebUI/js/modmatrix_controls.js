/* --- ABDEEP MODULATION MATRIX CONTROLS ---
   HTML de los 32 slots, selectores Source/Dest y sliders de profundidad
   Extraído de modmatrix.js.
*/

window._buildModMatrixSlotsHtml = function(totalSlots) {
    let html = '';
    for (let slot = 1; slot <= totalSlots; slot++) {
        const nrpnInfo = slot <= 8 ? `${93 + (slot - 1) * 3}/${94 + (slot - 1) * 3}/${95 + (slot - 1) * 3}` : `EXT-${slot}`;
        html += `
            <div class="modmatrix-slot" data-slot="${slot}" style="${slot > 8 ? 'display:none;' : ''}">
                <div class="modmatrix-slot-title">Modulation Slot ${slot}</div>
                <div class="modmatrix-selector-row">
                    <button class="modmatrix-selector-btn" id="mod-src-btn-${slot}" data-type="src">Source: None</button>
                    <button class="modmatrix-selector-btn" id="mod-dest-btn-${slot}" data-type="dest">Dest: None</button>
                </div>
                <div class="modmatrix-flow-arrow" id="mod-flow-arrow-${slot}">
                    <span class="arrow-path">&#x2500;</span><span class="arrow-depth-indicator">&#x2500;</span><span class="arrow-path">&#x2500;</span><span class="arrow-path">&#x25B6;</span>
                </div>
                <div class="modmatrix-depth-row">
                    <span class="label" style="font-size: 7px; color:var(--text-dim);">DEPTH</span>
                    <div class="modmatrix-h-slider" id="mod-depth-slider-${slot}">
                        <div class="track"></div>
                        <div class="fill pos"></div>
                        <div class="fill neg"></div>
                        <div class="handle" style="left: 50%;"></div>
                    </div>
                    <div class="modmatrix-depth-value" id="mod-depth-txt-${slot}">0</div>
                </div>
                <div class="modmatrix-slot-info" style="display:flex;justify-content:space-between;margin-top:2px;gap:4px">
                    <span style="font-size:var(--text-2xs);color:var(--text-faint)">NRPN: ${nrpnInfo}</span>
                    <span class="mod-slot-active-badge" id="mod-active-badge-${slot}" style="font-size:var(--text-2xs);color:var(--text-faint)">OFF</span>
                </div>
            </div>
        `;
    }
    return html;
};

window._bindModMatrixSelectors = function(gridContainer, dropdownList) {
    gridContainer.querySelectorAll('.modmatrix-selector-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const rect = btn.getBoundingClientRect();
            const isSource = btn.getAttribute('data-type') === 'src';
            const slot = btn.closest('.modmatrix-slot').getAttribute('data-slot');

            dropdownList.style.top = (rect.bottom + window.scrollY) + 'px';
            dropdownList.style.left = (rect.left + window.scrollX) + 'px';
            dropdownList.style.width = rect.width + 'px';
            dropdownList.style.display = 'block';

            const items = isSource ? window.MOD_SOURCES : window.FULL_MOD_DESTINATIONS;
            let listHtml = '';
            items.forEach((itemText, index) => {
                listHtml += `<div class="modmatrix-dropdown-item" data-index="${index}">${itemText}</div>`;
            });
            dropdownList.innerHTML = listHtml;

            dropdownList.querySelectorAll('.modmatrix-dropdown-item').forEach(item => {
                item.addEventListener('click', () => {
                    const selectedIdx = parseInt(item.getAttribute('data-index'), 10);
                    const selectedText = item.innerText;
                    btn.innerText = (isSource ? 'Source: ' : 'Dest: ') + selectedText;
                    dropdownList.style.display = 'none';

                    if (isSource) {
                        window.applyButtonColor(btn, selectedIdx > 0 ? window.getSrcCategoryColor(selectedIdx) : null);
                    } else {
                        window.applyButtonColor(btn, selectedIdx > 0 ? window.getDestCategoryColor(selectedIdx) : null);
                    }

                    const paramId = isSource ? `mod_matrix_slot${slot}_src` : `mod_matrix_slot${slot}_dest`;
                    const maxVal = isSource ? 22.0 : 129.0;

                    if (getBridge()) {
                        getBridge().setParameter(paramId, selectedIdx / maxVal);
                    }
                });
            });
        });
    });
};

window._bindModMatrixDepthSliders = function(totalSlots) {
    for (let slot = 1; slot <= totalSlots; slot++) {
        const slider = document.getElementById(`mod-depth-slider-${slot}`);
        if (!slider) {continue;}
        const handle = slider.querySelector('.handle');
        const txtVal = document.getElementById(`mod-depth-txt-${slot}`);

        let isDragging = false;

        const updateDepth = (clientX) => {
            const rect = slider.getBoundingClientRect();
            let pct = (clientX - rect.left) / rect.width;
            pct = Math.max(0, Math.min(1, pct));

            handle.style.left = (pct * 100) + '%';
            window.updateSliderFill(slider, pct);

            const bipolarVal = (pct * 2.0) - 1.0;
            const scaledInt = Math.round(bipolarVal * 128);
            txtVal.innerText = scaledInt;

            const paramId = `mod_matrix_slot${slot}_depth`;
            if (getBridge()) {
                getBridge().setParameter(paramId, pct);
            }
        };

        slider.addEventListener('pointerdown', (e) => {
            isDragging = true;
            slider.setPointerCapture(e.pointerId);
            updateDepth(e.clientX);
        });

        slider.addEventListener('pointermove', (e) => {
            if (isDragging) {updateDepth(e.clientX);}
        });

        slider.addEventListener('pointerup', () => {
            isDragging = false;
        });
    }
};
