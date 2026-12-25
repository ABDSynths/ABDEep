/**
 * @file bridge-param-maps-bytes.js
 * @purpose Conjuntos de bytes bipolares y mapas de bytes enum para el DualMidiBridge.
 * Extraído de bridge-param-maps.js (B9d).
 */

// Conjunto de bytes bipolares (centro=0, raw=128)
// Nota: el byte 42 (vcf_env_depth) es unipolar 0..255; la polaridad se controla por el byte 50 (vcf_env_polarity)
const BIPOLAR_BYTES = new Set([27, 83, 91, 95, 98, 101, 104, 107, 110, 113, 116, 123, 124, 125, 126, 127,
    128, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143,
    144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154
]);

// Mapa de bytes enum: byteOffset → rango máximo
const ENUM_BYTES = {
    2: 6, 3: 1, 4: 1, 9: 6, 10: 1, 11: 1, 14: 2, 15: 2, 16: 5, 17: 5, 18: 1, 19: 1, 20: 1, 22: 6, 32: 6,
    35: 13, 38: 1, 46: 1, 50: 1, 51: 1, 52: 1,
    57: 4, 66: 4, 75: 4, 84: 2, 85: 12, 86: 3, 92: 1,
    // Matriz de modulación (93-116). EL VALOR DEL ENUM ES EL CÓDIGO DEL BYTE
    // (ModulationMatrix.h: kNone=0, LFO 1-8, ... y 129 el último destino
    // alcanzable), así que estas 16 entradas son SELECTORES indexados, no
    // faders: fuente 0..22 (23 códigos) y destino 0..129 (130 códigos).
    // Con el códec value (raw/255) el selector de fuente usaba solo el 8,6%
    // del recorrido y el de destino el 50,6%, y round(norm*22) daba 2 para
    // el código 22: 20 de las 23 fuentes eran inalcanzables desde la UI.
    93: 22, 94: 129, 96: 22, 97: 129, 99: 22, 100: 129, 102: 22, 103: 129,
    105: 22, 106: 129, 108: 22, 109: 129, 111: 22, 112: 129, 114: 22, 115: 129,
    117: 1, 118: 15, 119: 31, 121: 2, 155: 1, 156: 10, 158: 12, 159: 1, 161: 1, 162: 64, 164: 3, 165: 9,
    166: 49, 179: 49, 192: 49, 205: 49,         222: 2,
    245: 2,
    246: 2,
    247: 1,
    306: 1
};

export { BIPOLAR_BYTES, ENUM_BYTES };
