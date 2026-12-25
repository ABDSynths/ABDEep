#!/usr/bin/env node
/**
 * Generador del binding del CONTRATO de efectos para el WebUI.
 *
 *   node scripts/generate_fx_contract.mjs           # escribe el .gen.js + modulos
 *   node scripts/generate_fx_contract.mjs --check   # solo comprueba (CI)
 *
 * POR QUE UN GENERADOR Y NO UN IMPORT. El contrato vive en ABDSharedAssets
 * (`contracts/fx-effects.json`), que es un repositorio hermano, y el WebUI lo
 * consume como COPIA GESTIONADA. No se puede importar directamente por dos
 * razones estructurales, no de gusto:
 *
 *   1. Los ficheros `WebUI/js/effects_*.js` son SCRIPTS CLASICOS (no ESM): se
 *      cargan con `<script src=...>` y se hablan por `window`. El unico punto
 *      ESM del WebUI son las dos entradas de Vite (`keyboard.js`, `fit-stage.js`).
 *   2. El resource provider sirve el arbol crudo de `WebUI/` cuando no hay
 *      `dist/`, y en ese modo el contrato -que vive fuera del arbol- no tiene
 *      ruta que servir.
 *
 * Un .gen clasico dentro del arbol resuelve las dos cosas y cabe en los tres
 * modos de servicio (arbol crudo, dev server de Vite y bundle).
 *
 * QUE SUSTITUYE. Este generador es lo que mata a `FX_TYPE_NAMES` en
 * `WebUI/js/effects_data.js`: una lista escrita a mano de 57 nombres
 * DESALINEADA con la fabrica, que enumeraba los ids 0..56 en orden. A partir
 * del id 7 la etiqueta no correspondia al efecto, y la 22 (Deep Verb) no
 * figuraba como tal. La lista no podia quedarse bien porque el contrato ya
 * declara `generatedFrom: ABDEep/Source/DSP/FX/FXSlot_Factory.cpp`: la fabrica
 * es la verdad, y ahora la web lee de ahi.
 *
 * IDEMPOTENTE: solo escribe si el contenido cambia, para que regenerar sin
 * cambios no ensucie el diff (mismo criterio que `registry_generator.js`).
 *
 * Mismo patron que `registry.gen.js`: cabecera AUTO-GENERATED, envoltorio UMD, y
 * CI que regenera y compara. Si el contrato cambia y el .gen no, el CI falla.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');
const suiteRoot = resolve(repoRoot, '..');

const contractCandidates = [
  join(suiteRoot, 'ABDShared', 'Contracts', 'fx-effects.json'),
  join(suiteRoot, 'ABDSharedAssets', 'contracts', 'fx-effects.json'),
];
const contractPath = contractCandidates.find(existsSync);
const targetPath = join(repoRoot, 'WebUI', 'js', 'fx_contract.gen.js');

if (! contractPath) {
  console.error('No se encuentra el contrato compartido en ninguna de las rutas esperadas:');
  for (const c of contractCandidates) console.error(`  - ${c}`);
  console.error('Se espera ABDShared/Contracts/fx-effects.json o ABDSharedAssets/contracts/fx-effects.json junto a ABDEep.');
  process.exit(2);
}

const contractBytes = readFileSync(contractPath);
const contract = JSON.parse(contractBytes.toString('utf8'));
const effects = contract.effects ?? contract;

// El contrato es la fuente de verdad, pero una entrada sin id o sin nombre rompe
// la WebUI en silencio (el nombre saldria `undefined` en el panel). Se avisa
// aqui, en el generador, que es donde el fallo se ve claro.
const seenIds = new Set();

for (const effect of effects) {
  if (typeof effect.id !== 'number') {
    console.error(`Entrada del contrato sin id numerico: ${JSON.stringify(effect).slice(0, 80)}`);
    process.exit(2);
  }

  if (seenIds.has(effect.id)) {
    console.error(`El contrato repite el id ${effect.id}.`);
    process.exit(2);
  }

  seenIds.add(effect.id);

  if (typeof effect.name !== 'string' || effect.name.length === 0) {
    console.error(`El efecto ${effect.id} no tiene nombre.`);
    process.exit(2);
  }
}

// Los ids tienen que ser contiguos desde 0: el WebUI indexa por id y la ultima
// fila del rack es un desplegable, no un campo de texto.
const maxId = Math.max(...effects.map((e) => e.id));
const missing = [];

for (let id = 0; id <= maxId; id++) {
  if (! seenIds.has(id)) missing.push(id);
}

if (missing.length > 0) {
  console.error(`El contrato tiene huecos en los ids: ${missing.join(', ')}`);
  process.exit(2);
}

const sourceHash = createHash('sha256').update(contractBytes).digest('hex');

// Solo lo que el WebUI necesita, y en el orden del contrato.
const slim = effects.map((e) => ({
  id: e.id,
  name: e.name,
  engine: e.engine ?? null,
  variant: e.variant ?? null,
  family: e.family,
  params: e.params,
}));

const byId = {};
for (const effect of slim) byId[effect.id] = effect;

// Nombres indexados por id: la forma que indexes la UI.
const names = [];
for (let id = 0; id <= maxId; id++) names.push(byId[id].name);

const families = {};
for (const effect of slim) families[effect.family] = (families[effect.family] ?? 0) + 1;

const payload = {
  title: contract.title,
  generatedFrom: contract.generatedFrom,
  source: 'ABDSharedAssets/contracts/fx-effects.json',
  sourceHash,
  count: slim.length,
  maxId,
  families,
  names,
  effects: slim,
  byId,
};

// -- modulos clásicos < 200 linea cada uno (vm.runInContext no entiende ESM) --

const HEADER = `/* AUTO-GENERATED by scripts/generate_fx_contract.mjs from ${payload.source} — DO NOT EDIT. */\n`;

function dataModule (path, varName, value) {
  const json = JSON.stringify(value, null, 2);
  return HEADER + `/* eslint-disable */\n` + `window.${varName} = ${json};\n`;
}

// Divide slim en bloques preservando el orden del contrato (agrupado por familia,
// pero no estrictamente ordenado por id). Cada bloque ~20 efectos -> < 200 linea.
const CHUNK = 20;
const effectChunks = [];
for (let i = 0; i < slim.length; i += CHUNK) {
  effectChunks.push(slim.slice(i, i + CHUNK));
}

// Divide byId en bloques de 16 ids (0-15, 16-31, 32-47, 48-64), preservando el orden.
const byIdChunks = [];
for (let start = 0; start <= maxId; start += 16) {
  const end = Math.min(start + 15, maxId);
  const chunk = {};
  for (let id = start; id <= end; id++) {
    if (byId[id]) chunk[String(id)] = byId[id];
  }
  byIdChunks.push(chunk);
}

// Modulos de datos clásicos (asignan a window.FxContract_*).
const DATA_MODULES = [
  { path: 'js/fx_contract_meta.js',   varName: 'FxContract_META',   value: { title: payload.title, generatedFrom: payload.generatedFrom, source: payload.source, sourceHash: payload.sourceHash, count: payload.count, maxId: payload.maxId, families: payload.families } },
  { path: 'js/fx_contract_names.js',  varName: 'FxContract_NAMES',  value: payload.names },
];

effectChunks.forEach((chunk, i) => {
  DATA_MODULES.push({ path: `js/fx_contract_effects_${i}.js`, varName: `FxContract_EFFECTS_${i}`, value: chunk });
});
byIdChunks.forEach((chunk, i) => {
  DATA_MODULES.push({ path: `js/fx_contract_byId_${i}.js`,   varName: `FxContract_BYID_${i}`,   value: chunk });
});

// Fachada clásica: lee de window.FxContract_* y construye window.FxEffectsContract.
const effectRefs = effectChunks.map((_, i) => `window.FxContract_EFFECTS_${i}`).join(', ');
const byIdRefs = byIdChunks.map((_, i) => `window.FxContract_BYID_${i}`).join(', ');

const FACADE =
  HEADER +
  `/* eslint-disable */\n` +
  `(function () {\n` +
  `  'use strict';\n` +
  `  const meta = window.FxContract_META || {};\n` +
  `  const names = window.FxContract_NAMES || [];\n` +
  `  const effects = [${effectRefs}].flat();\n` +
  `  const byId = Object.assign({}, ${byIdRefs});\n` +
  `  const contrato = {\n` +
  `    title: meta.title,\n` +
  `    generatedFrom: meta.generatedFrom,\n` +
  `    source: meta.source,\n` +
  `    sourceHash: meta.sourceHash,\n` +
  `    count: meta.count,\n` +
  `    maxId: meta.maxId,\n` +
  `    families: meta.families,\n` +
  `    names,\n` +
  `    effects,\n` +
  `    byId\n` +
  `  };\n` +
  `  if (typeof module === "object" && module && module.exports) { module.exports = contrato; }\n` +
  `  if (typeof window !== "undefined") { window.FxEffectsContract = contrato; }\n` +
  `})();\n`;

const checkOnly = process.argv.includes('--check');
const current = existsSync(targetPath) ? readFileSync(targetPath, 'utf8') : null;

if (checkOnly) {
  if (current === null) {
    console.error(`${targetPath} no existe. Ejecuta: node scripts/generate_fx_contract.mjs`);
    process.exit(1);
  }

  const expected = FACADE;
  if (current !== expected) {
    if (current.replace(/\r\n/g, '\n') === expected) {
      console.error('STALE solo por el FIN DE LINEA: WebUI/js/fx_contract.gen.js tiene CRLF.');
      console.error('El contenido es identico al que genera el contrato; lo unico que');
      console.error('cambia es el salto de linea. Esto NO se arregla regenerando: el .gen');
      console.error('volveria a salir con LF y el checkout lo volveria a convertir.');
      console.error('La causa es core.autocrlf=true en un checkout que no lo cubre, y');
      console.error('WebUI/js/fx_contract.gen.js esta fijado a eol=lf en .gitattributes.');
      process.exit(1);
    }

    console.error('STALE: WebUI/js/fx_contract.gen.js no coincide con el contrato compartido.');
    console.error('El contrato cambio, o alguien edito el .gen a mano. Regenera con:');
    console.error('  node scripts/generate_fx_contract.mjs');
    process.exit(1);
  }

  console.log(`OK: fx_contract.gen.js al dia (${slim.length} efectos, hash ${sourceHash.slice(0, 12)}).`);
  process.exit(0);
}

// Escribir los modulos de datos y la fachada.
for (const entry of DATA_MODULES) {
  const p = join(repoRoot, 'WebUI', entry.path);
  const content = dataModule(entry.path, entry.varName, entry.value);
  const cur = existsSync(p) ? readFileSync(p, 'utf8') : null;
  if (cur !== content) {
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, content, 'utf8');
  }
}

if (current === FACADE) {
  console.log(`Sin cambios: ${targetPath} (${slim.length} efectos, hash ${sourceHash.slice(0, 12)}).`);
  process.exit(0);
}

mkdirSync(dirname(targetPath), { recursive: true });
writeFileSync(targetPath, FACADE, 'utf8');

console.log(`fx_contract.gen.js <- ${payload.source} (${slim.length} efectos, hash ${sourceHash.slice(0, 12)}).`);
