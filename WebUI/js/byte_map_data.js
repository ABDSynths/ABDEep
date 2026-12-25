/**
 * @file byte_map_data.js
 * @purpose Mapa descriptivo de los 242 bytes del preset DeepMind 12 (fachada B9d).
 *   Cada entrada tiene: { param, region, type, enumLabels?, description }
 *   Usado por el decoded dump viewer en Settings > Dump.
 * Extraído de byte_map.js.
 */

import { map } from './byte_map_build.js';

window.BYTE_MAP = map;

export { map };
const BYTE_MAP = map;
export { BYTE_MAP };
