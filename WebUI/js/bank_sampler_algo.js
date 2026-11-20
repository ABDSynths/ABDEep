/**
 * @purpose Stratified sampling logic for synth banks — pure algorithmic functions
 * for low-cost, high-reliability validation. Extracted from bank_sampler.js.
 * @purpose_en Stratified sampling and round-trip validation for program banks (pure logic).
 */

function selectStratifiedPresetSample(bank, options) {
    if (!options) { options = {}; }
    const budget = options.budget || 12;
    const selected = [];
    const selectedIndices = {};

    function addSelected(index, reason) {
        if (selectedIndices[index]) {
            const found = selected.find((s) => s.index === index);
            if (found && found.reasons.indexOf(reason) === -1) { found.reasons.push(reason); }
            return;
        }
        selectedIndices[index] = true;
        selected.push({ index, reasons: [reason] });
    }

    // 1. Positional boundaries (always 0, 1, 63, 64, 126, 127 if bank has them)
    for (const idx of [0, 1, 63, 64, 126, 127]) {
        if (bank[idx]) { addSelected(idx, 'edge-index'); }
    }
    if (selected.length >= budget) { return selected.slice(0, budget); }

    // 2. Compute scores for all remaining candidates
    const candidates = [];
    const criticalOffsets = [39, 80, 81, 82, 83];
    for (let i = 0; i < 128; i++) {
        if (!bank[i] || selectedIndices[i]) { continue; }
        const patch = bank[i];
        const bytes = patch.unpackedBytes;
        if (!bytes) { continue; }

        let extremeCount = 0;
        for (const offset of criticalOffsets) {
            const val = bytes[offset];
            if (val === 0 || val === 127 || val === 128 || val === 255) { extremeCount++; }
        }

        const name = patch.name || '';
        const nameLen = name.length;
        const hasSpace = name.indexOf(' ') !== -1 ? 1 : 0;
        let asciiVariety = 0;
        for (let ci = 0; ci < nameLen; ci++) {
            const code = name.charCodeAt(ci);
            if (code < 32 || code > 126) { asciiVariety++; }
        }

        const uniqueBytesSet = {};
        for (let bi = 0; bi < bytes.length; bi++) { uniqueBytesSet[bytes[bi]] = true; }
        const uniqueByteCount = Object.keys(uniqueBytesSet).length;
        const score = (extremeCount * 10) + (nameLen * 0.5) + (hasSpace * 2) + (asciiVariety * 5) + (uniqueByteCount * 0.2);

        candidates.push({ index: i, patch, score, extremeCount, nameLen, uniqueByteCount });
    }

    candidates.sort((a, b) => b.score - a.score);

    // 3. Select rest using greedy diversity
    while (selected.length < budget && candidates.length > 0) {
        let bestCandidateIdx = -1;
        let maxMinDistance = -1;

        for (let c = 0; c < candidates.length; c++) {
            const cand = candidates[c];
            let minDistance = Infinity;
            for (let si2 = 0; si2 < selected.length; si2++) {
                const selPatch = bank[selected[si2].index];
                if (!selPatch || !selPatch.unpackedBytes) { continue; }
                let dist = 0;
                for (let b = 0; b < 242; b++) {
                    dist += Math.abs(cand.patch.unpackedBytes[b] - selPatch.unpackedBytes[b]);
                }
                if (dist < minDistance) { minDistance = dist; }
            }
            const diversityScore = cand.score + (minDistance * 0.01);
            if (diversityScore > maxMinDistance) {
                maxMinDistance = diversityScore;
                bestCandidateIdx = c;
            }
        }

        if (bestCandidateIdx === -1) { break; }
        const chosen = candidates.splice(bestCandidateIdx, 1)[0];
        let reason = 'diverse-entropy';
        if (chosen.extremeCount > 0) { reason = 'critical-byte-extreme'; }
        else if (chosen.nameLen > 10) { reason = 'complex-name'; }
        addSelected(chosen.index, reason);
    }

    return selected;
}

function runStratifiedBankValidation(bank, options) {
    if (!options) { options = {}; }
    const sample = selectStratifiedPresetSample(bank, options);
    const results = {
        sampleSize: sample.length,
        selected: sample,
        exactMatches: 0,
        mismatches: 0,
        perPatch: []
    };

    const buildFn = (typeof window !== 'undefined' && window.buildSingleSysex) || (typeof buildSingleSysex !== 'undefined' ? buildSingleSysex : null);
    const parseFn = (typeof window !== 'undefined' && window.parseSyxFile) || (typeof parseSyxFile !== 'undefined' ? parseSyxFile : null);

    for (const item of sample) {
        const patch = bank[item.index];
        if (!patch || !patch.unpackedBytes) { continue; }

        let match = true;
        const divergentOffsets = [];

        if (buildFn && parseFn) {
            const parsed = parseFn(buildFn(patch));
            if (parsed && parsed.patches && parsed.patches[0]) {
                const rebuilt = parsed.patches[0].unpackedBytes;
                const orig = patch.unpackedBytes;
                for (let b = 0; b < 242; b++) {
                    if (orig[b] !== rebuilt[b]) {
                        match = false;
                        divergentOffsets.push({ offset: b, expected: orig[b], actual: rebuilt[b] });
                    }
                }
            } else {
                match = false;
            }
        }

        if (match) { results.exactMatches++; }
        else { results.mismatches++; }

        results.perPatch.push({
            index: item.index,
            name: patch.name || ('Patch ' + item.index),
            reasons: item.reasons,
            exactMatch: match,
            divergentOffsets
        });
    }

    return results;
}

if (typeof module !== 'undefined' && module.exports) {
    module.exports = { selectStratifiedPresetSample, runStratifiedBankValidation };
}
