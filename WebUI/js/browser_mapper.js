/**
 * @purpose Maps raw SysEx payload bytes to normalized UI parameters.
 * @purpose_en SysEx byte-to-parameter mapper facade (B9b).
 * Capa clásica (sin ESM) que reexpone las funciones de los módulos
 * empaquetados browser_mapper_trigger.js y browser_mapper_init.js.
 * Todas las funciones viven en window.* gracias a las asignaciones
 * al final de esos módulos.
 */

// eslint-disable-next-line no-var
var Logger = globalThis.Logger || console;

// triggerMidiDump, createInitSawPatch y loadInitSawPatch se asignan
// a window desde browser_mapper_trigger.js y browser_mapper_init.js
// (módulos ESM empaquetados). Esta fachada solo existe para mantener
// la ruta de archivo esperada por el contrato de distribución.
