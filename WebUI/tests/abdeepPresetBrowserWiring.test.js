// The preset browser asks the page to apply a patch with env.triggerMidiDump.
// That function lives in the ESM module js/browser_mapper_trigger.js: the classic
// file js/browser_mapper.js is only a comment facade and defines nothing. When
// index.html does not load the module, every Load click is skipped without an
// error and the engine keeps the old patch. This test fails if that wiring goes
// away, and checks the bundle the plugin embeds when it exists.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const read = (rel) => readFileSync(resolve(root, rel), 'utf8');

describe('preset browser wiring', () => {
  it('index.html loads the two mapper modules', () => {
    const html = read('index.html');
    expect(html).toMatch(/<script type="module" src="js\/browser_mapper_trigger\.js"><\/script>/);
    expect(html).toMatch(/<script type="module" src="js\/browser_mapper_init\.js"><\/script>/);
  });

  it('the classic facade does not define the apply function', () => {
    const facade = read('js/browser_mapper.js');
    expect(facade).not.toMatch(/function triggerMidiDump\(/);
  });

  it('the module publishes window.triggerMidiDump', () => {
    const mod = read('js/browser_mapper_trigger.js');
    expect(mod).toMatch(/export function triggerMidiDump\(/);
    expect(mod).toMatch(/window\.triggerMidiDump = triggerMidiDump;/);
  });

  it('the bank manager applies a preset through that function', () => {
    const adapter = read('js/abdeep_workspace_adapter.js');
    expect(adapter).toMatch(/onLoadSlot:/);
    expect(adapter).toMatch(/env\?\.triggerMidiDump\?\.\(/);
  });

  it('the built bundle the plugin embeds defines it', () => {
    // Vite bundles the ESM entries into dist/assets/index.js (stable name: the
    // host resolves by path, not by a hashed name) and the dist page loads it.
    const bundle = resolve(root, 'dist/assets/index.js');
    if (!existsSync(bundle)) return; // no build yet: the checks above still hold
    const html = read('dist/index.html');
    expect(html).toMatch(/src="\.\/assets\/index\.js"/);
    expect(read('dist/assets/index.js')).toMatch(/window\.triggerMidiDump=/);
  });
});
