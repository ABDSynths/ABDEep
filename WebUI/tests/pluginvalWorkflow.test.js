/**
 * pluginvalWorkflow.test.js — Guard del workflow .github/workflows/pluginval.yml
 *
 * Verifica que el workflow delega en ABDSynths/ABDShared/.github/workflows/reusable-pluginval.yml@v1.2.0
 * con los parámetros actuales Zero-JUCE de ABDEep (dry/, ABDEep_VST3, ABDEep.vst3, strictness 10).
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..', '..');
const WF = path.join(ROOT, '.github', 'workflows', 'pluginval.yml');
const yml = fs.readFileSync(WF, 'utf8');

describe('.github/workflows/pluginval.yml — job pluginval', () => {
  it('delega en reusable-pluginval.yml@v1.2.0 con target ABDEep_VST3 y strictness 10', () => {
    expect(yml).toContain('uses: ABDSynths/ABDShared/.github/workflows/reusable-pluginval.yml@v1.2.0');
    expect(yml).toContain('vst3-target: ABDEep_VST3');
    expect(yml).toContain('vst3-name: ABDEep.vst3');
    expect(yml).toContain('strictness-level: 10');
    expect(yml).toContain('cmake-source-dir: dry');
  });

  it('usa concurrency group + permissions contents: read', () => {
    expect(yml).toContain('group: pluginval-${{ github.ref }}');
    expect(yml).toContain('permissions:');
    expect(yml).toContain('contents: read');
  });
});
