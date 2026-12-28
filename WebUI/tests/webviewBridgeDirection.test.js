/**
 * Guard de dirección del canal nativo → JS de JUCE WebView2 — ABDEep.
 *
 * Lógica compartida de la suite (ABDSharedCode/WebView2Bridge/testing/webviewBridgeDirection.js):
 * En JUCE 8, `window.__JUCE__.backend.emitEvent(...)` es el canal JS → nativo, así que
 * escribirlo desde C++ descarta el mensaje en silencio; el canal nativo → JS es
 * `WebBrowserComponent::emitEventIfBrowserIsVisible(eventId, obj)`.
 *
 * ABDEep Fase 4: Unificación del WebView2Bridge.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { describe, it, expect } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(here, '../../Source');

const helperCandidates = [
  path.resolve(here, '../../../ABDShared/Packages/WebView2Bridge/testing/webviewBridgeDirection.js'),
  path.resolve(here, '../../../ABDShared/Code/WebView2Bridge/testing/webviewBridgeDirection.js'),
  path.resolve(here, '../../../ABDSharedCode/WebView2Bridge/testing/webviewBridgeDirection.js')
];
const helperPath = helperCandidates.find(fs.existsSync) ?? helperCandidates[0];
const {
  scanForForbiddenCalls,
} = await import(pathToFileURL(helperPath).href);

describe('canal nativo → JS del WebView — guard de dirección (Zero-JUCE PluginWrapper)', () => {
  it('ningún fichero C++ usa backend.emitEvent desde C++', () => {
    const findings = scanForForbiddenCalls(sourceRoot);
    expect(findings).toEqual([]);
  });

  it('el adaptador nativo implementa IPluginEngine sin JUCE WebBrowserComponent', () => {
    const adapter = fs.readFileSync(path.join(sourceRoot, 'Plugin/ABDEepPluginAdapter.cpp'), 'utf8');
    const adapterState = fs.readFileSync(path.join(sourceRoot, 'Plugin/ABDEepPluginAdapter_State.cpp'), 'utf8');

    expect(adapter).toContain('createPluginEngine()');
    expect(adapterState).toContain('handleCustomBridgeCall');
    expect(adapterState).toContain('serializeStateJson');
    expect(adapterState).toContain('deserializeStateJson');
    expect(adapter).not.toContain('backend.emitEvent');
    expect(adapterState).not.toContain('backend.emitEvent');
  });
});
