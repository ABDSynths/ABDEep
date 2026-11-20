/**
 * @purpose Returns hardware FX maximums and maps raw SysEx dump bytes to normalized values.
 */

function fxParamHardwareMax(fxType, paramIndex) {
    switch (fxType) {
        case 1:
        case 2:
        case 3:
        case 4:
        case 5:
        case 6:
        case 26:
        case 27:
            if (paramIndex === 1) { return 50.0; }
            if (paramIndex === 2) { return 60.0; }
            if (paramIndex === 3) { return 50.0; }
            if (paramIndex === 4 && fxType !== 3 && fxType !== 5) { return 50.0; }
            if (paramIndex === 6 || paramIndex === 7) { return 50.0; }
            return 100.0;
        case 7:
            if (paramIndex === 8) { return 1.0; }
            return 40.0;
        case 8:
            if (paramIndex === 1 || paramIndex === 2) { return 50.0; }
            if (paramIndex === 4) { return 3.0; }
            if (paramIndex === 6) { return 6.0; }
            if (paramIndex === 9 || paramIndex === 10) { return 50.0; }
            if (paramIndex === 11) { return 1.0; }
            return 100.0;
        case 9:
            if (paramIndex === 1) { return 140.0; }
            if (paramIndex === 2 || paramIndex === 3) { return 60.0; }
            if (paramIndex === 4) { return 12.0; }
            if (paramIndex === 6 || paramIndex === 8 || paramIndex === 9 || paramIndex === 11) { return 40.0; }
            if (paramIndex === 7 || paramIndex === 10) { return 128.0; }
            return 100.0;
        case 10:
        case 11:
            if (paramIndex >= 1 && paramIndex <= 4) { return 50.0; }
            if (paramIndex >= 6) { return 50.0; }
            return 100.0;
        case 12:
            if (paramIndex === 0) { return 200.0; }
            if (paramIndex === 1) { return 3.0; }
            if (paramIndex >= 2 && paramIndex <= 4) { return 50.0; }
            if (paramIndex === 6) { return 1.0; }
            if (paramIndex === 7) { return 2.0; }
            if (paramIndex === 8) { return 20.0; }
            if (paramIndex === 9 || paramIndex === 10) { return 40.0; }
            return 100.0;
        case 13:
            if (paramIndex === 1) { return 255.0; }
            if (paramIndex === 2) { return 3.0; }
            if (paramIndex === 3 || paramIndex === 4) { return 8.0; }
            if (paramIndex === 5) { return 200.0; }
            if (paramIndex >= 6) { return 50.0; }
            return 100.0;
        case 14:
            if (paramIndex === 1 || paramIndex === 3 || paramIndex === 5 || paramIndex === 8) { return 50.0; }
            if (paramIndex === 2 || paramIndex === 6 || paramIndex === 9) { return 40.0; }
            if (paramIndex === 4 || paramIndex === 7) { return 8.0; }
            if (paramIndex === 10) { return 1.0; }
            return 100.0;
        case 15:
            if (paramIndex === 1 || paramIndex === 2 || paramIndex === 5 || paramIndex === 7 || paramIndex === 9) { return 50.0; }
            if (paramIndex === 3) { return 6.0; }
            if (paramIndex === 4 || paramIndex === 6 || paramIndex === 8) { return 8.0; }
            if (paramIndex === 10) { return 1.0; }
            return 100.0;
        case 16:
            if (paramIndex === 2 || paramIndex === 3) { return 50.0; }
            if (paramIndex === 4) { return 40.0; }
            if (paramIndex === 6 || paramIndex === 7) { return 1.0; }
            return 100.0;
        case 17:
            if (paramIndex === 2) { return 100.0; }
            return 1.0;
        case 18:
            if (paramIndex <= 7) { return 50.0; }
            if (paramIndex === 8) { return 1.0; }
            return 100.0;
        case 19:
            if (paramIndex <= 2) { return 1.0; }
            if (paramIndex >= 3 && paramIndex <= 7) { return 50.0; }
            return 100.0;
        case 20:
            if (paramIndex === 1) { return 36.0; }
            if (paramIndex >= 2 && paramIndex <= 5) { return 20.0; }
            if (paramIndex >= 6 && paramIndex <= 8) { return 40.0; }
            return 100.0;
        case 21:
            if (paramIndex === 3 || paramIndex === 4) { return 50.0; }
            return 100.0;
        case 22:
            if (paramIndex === 0) { return 10.0; }
            if (paramIndex === 3) { return 150.0; }
            return 100.0;
        case 23:
        case 24:
            if (paramIndex >= 1 && paramIndex <= 10) { return 50.0; }
            return 100.0;
        case 25:
            if (paramIndex === 0) { return 151.0; }
            if (paramIndex === 1) { return 13.0; }
            if (paramIndex >= 2 && paramIndex <= 10) { return 50.0; }
            return 100.0;
        case 28:
            if (paramIndex === 11) { return 1.0; }
            return 100.0;
        case 29:
        case 35:
            if (paramIndex === 0 || paramIndex === 6) { return 24.0; }
            if (paramIndex === 4 || paramIndex === 10) { return 40.0; }
            if (paramIndex === 11) { return 50.0; }
            return 100.0;
        case 30:
            if (paramIndex === 0 || paramIndex === 2 || paramIndex === 5 || paramIndex === 8) { return 50.0; }
            if (paramIndex === 10) { return 1.0; }
            return 100.0;
        case 31:
            if (paramIndex === 0) { return 3.0; }
            if (paramIndex === 1 || paramIndex === 7) { return 40.0; }
            if (paramIndex === 3 || paramIndex === 9) { return 5.0; }
            if (paramIndex === 5 || paramIndex === 11) { return 25.0; }
            if (paramIndex === 6) { return 40.0; }
            return 100.0;
        case 32:
            if (paramIndex === 1) { return 5.0; }
            if (paramIndex >= 2 && paramIndex <= 9) { return 50.0; }
            if (paramIndex === 10) { return 11.0; }
            if (paramIndex === 11) { return 50.0; }
            return 100.0;
        case 33:
            if (paramIndex === 0 || (paramIndex >= 2 && paramIndex <= 4)) { return 50.0; }
            if (paramIndex === 5) { return 12.0; }
            if (paramIndex === 6) { return 2.0; }
            if (paramIndex === 7) { return 1.0; }
            return 100.0;
        case 34:
            if (paramIndex === 3 || paramIndex === 4) { return 8.0; }
            if (paramIndex === 5) { return 24.0; }
            if (paramIndex === 8) { return 3.0; }
            if (paramIndex === 9 || paramIndex === 10) { return 50.0; }
            if (paramIndex === 11) { return 1.0; }
            return 100.0;
        default:
            return 100.0;
    }
}
window.fxParamHardwareMax = fxParamHardwareMax;

function rawPatchByteToNormalized(patchBytes, byteOffset) {
    if (!patchBytes) { return 0.0; }
    const raw = patchBytes[byteOffset] !== undefined ? patchBytes[byteOffset] : 0;

    if (byteOffset === 35) {
        return Math.max(0.0, Math.min(1.0, raw / 13.0));
    }
    if (byteOffset >= 218 && byteOffset <= 221) {
        return Math.max(0.0, Math.min(1.0, raw / 100.0));
    }
    if (byteOffset >= 167 && byteOffset <= 178) {
        return Math.max(0.0, Math.min(1.0, raw / fxParamHardwareMax(patchBytes[166] || 0, byteOffset - 167)));
    }
    if (byteOffset >= 180 && byteOffset <= 191) {
        return Math.max(0.0, Math.min(1.0, raw / fxParamHardwareMax(patchBytes[179] || 0, byteOffset - 180)));
    }
    if (byteOffset >= 193 && byteOffset <= 204) {
        return Math.max(0.0, Math.min(1.0, raw / fxParamHardwareMax(patchBytes[192] || 0, byteOffset - 193)));
    }
    if (byteOffset >= 206 && byteOffset <= 217) {
        return Math.max(0.0, Math.min(1.0, raw / fxParamHardwareMax(patchBytes[205] || 0, byteOffset - 206)));
    }
    return window.BRIDGE_PARAM_MAPS.rawToNormalized(byteOffset, raw);
}
window.rawPatchByteToNormalized = rawPatchByteToNormalized;
