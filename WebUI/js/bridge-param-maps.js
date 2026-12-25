/**
 * @purpose Mapas de parámetros estáticos y funciones de conversión raw↔normalized para el DualMidiBridge.
 * @purpose_en Static parameter maps and raw↔normalized conversion helpers for DualMidiBridge.
 * @classification Data Configuration
 * @complexity Low
 * Facade over bridge-param-maps-bytes.js and bridge-param-maps-params.js (B9d).
 */

import { BIPOLAR_BYTES, ENUM_BYTES } from './bridge-param-maps-bytes.js';
import {
    PARAM_TO_BYTE_OFFSET,
    PARAM_TO_CC,
    BYTE_OFFSET_TO_PARAM_IDS,
    CC_TO_PARAM,
    ADVANCED_TO_HW_FALLBACK
} from './bridge-param-maps-params.js';

window.BRIDGE_PARAM_MAPS = (function() {
    return {
        BIPOLAR_BYTES: BIPOLAR_BYTES,
        ENUM_BYTES: ENUM_BYTES,
        PARAM_TO_BYTE_OFFSET: PARAM_TO_BYTE_OFFSET,
        PARAM_TO_CC: PARAM_TO_CC,
        BYTE_OFFSET_TO_PARAM_IDS: BYTE_OFFSET_TO_PARAM_IDS,
        CC_TO_PARAM: CC_TO_PARAM,
        ADVANCED_TO_HW_FALLBACK: ADVANCED_TO_HW_FALLBACK,

        /** Convierte valor raw (0-255) a normalized (0-1). Maneja bipolares y enums. */
        rawToNormalized: function(byteOffset, rawValue) {
            if (BIPOLAR_BYTES.has(byteOffset)) {
                const val = rawValue < 128 ? (rawValue / 128.0) * 0.5 : 0.5 + ((rawValue - 128) / 127.0) * 0.5;
                return Math.max(0, Math.min(1, val));
            }
            if (ENUM_BYTES[byteOffset] !== undefined) {
                return Math.min(1, rawValue / ENUM_BYTES[byteOffset]);
            }
            return rawValue / 255.0;
        },

        /** Convierte valor normalized (0-1) a raw (0-255). Maneja bipolares y enums. */
        normalizedToRaw: function(byteOffset, normalizedValue) {
            if (BIPOLAR_BYTES.has(byteOffset)) {
                const n = Math.max(0, Math.min(1, normalizedValue));
                if (n <= 0.5) {
                    return Math.round(n * 2.0 * 128.0);
                }
                return Math.round(128.0 + (n - 0.5) * 2.0 * 127.0);
            }
            if (ENUM_BYTES[byteOffset] !== undefined) {
                return Math.round(normalizedValue * ENUM_BYTES[byteOffset]);
            }
            return Math.round(normalizedValue * 255.0);
        }
    };
})();

export { BIPOLAR_BYTES, ENUM_BYTES, PARAM_TO_BYTE_OFFSET, PARAM_TO_CC, BYTE_OFFSET_TO_PARAM_IDS, CC_TO_PARAM, ADVANCED_TO_HW_FALLBACK };
