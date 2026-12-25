/**
 * Pipeline de build del WebUI (Vite) de ABDEep.
 *
 * El WebUI nativo es una pagina de scripts CLASICOS con dos entradas ESM que
 * traen bare imports (@abdsynths/midi-keyb para el keybed, @abdsynths/shared
 * para fitStage). El WebView2 no tiene node_modules, asi que sin bundle esas
 * dos no resuelven y el keybed no monta: este test fija el contrato de las
 * CUATRO piezas que lo hacen funcionar, para que no se rompa en silencio.
 *
 *   1. El runner (scripts/build_webui.js) y la config de Vite existen y estan
 *      colgados de package.json (npm run bundle / npm run dev).
 *   2. La config de build empaqueta las dos entradas ESM y replica el arbol
 *      estatico (js/dsp-processor.js, wasm... los carga el runtime por ruta).
 *   3. El runner verifica el bundle: 0 bare imports @abdsynths/* sin resolver,
 *      el keybed dentro y los ficheros que Vite no puede rastrear.
 *   4. El host prefiere dist: provider -> dist antes que disco crudo, CMake
 *      embebe dist si existe, dist ignorado por git y build.bat lo genera antes
 *      de configurar CMake.
 *   5. Los paquetes compartidos se declaran `workspace:*`: empaquetar no arregla
 *      un enlace roto (una copia vendored en node_modules serviria fuentes
 *      congeladas y el bundle dejaria de seguir al monorepo).
 *   6. En Debug el editor puede cargar el dev server de Vite (recarga en vivo sin
 *      empaquetar), pero un Release NO compila ese camino: el binario que se
 *      reparte jamas depende de un localhost.
 */

import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(__dirname, '..', '..');
const webui = (rel) => path.join(ROOT, 'WebUI', rel);
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const pkg = JSON.parse(read('package.json'));
const runner = read('scripts/build_webui.js');
const buildConfig = read('WebUI/vite.build.config.js');
const devConfig = read('WebUI/vite.config.js');
const dryCmake = read('dry/CMakeLists.txt');
const adapterState = read('Source/Plugin/ABDEepPluginAdapter_State.cpp');
const adapter = read('Source/Plugin/ABDEepPluginAdapter.cpp');
const cmake = read('CMakeLists.txt');
const bat = read('build.bat');

describe('pipeline de build del WebUI', () => {
    it('esta declarado en package.json y los ficheros existen', () => {
        expect(pkg.scripts.bundle).toContain('scripts/build_webui.js');
        expect(pkg.scripts.dev).toContain('WebUI/vite.config.js');
        expect(fs.existsSync(path.join(ROOT, 'scripts', 'build_webui.js'))).toBe(true);
        expect(fs.existsSync(webui('vite.build.config.js'))).toBe(true);
        expect(fs.existsSync(webui('vite.config.js'))).toBe(true);
    });

    it('la config de build empaqueta las entradas ESM y replica el arbol estatico', () => {
        // Las dos entradas con bare imports: empaquetadas, NUNCA copiadas crudas.
        expect(buildConfig).toContain("const MODULE_ENTRIES = ['js/keyboard.js', 'js/fit-stage.js'];");
        expect(buildConfig).toContain("const STATIC_EXCLUDE = ['node_modules', 'tests', 'tmp', 'scripts', 'src', 'WebUI', 'dist'];");
        expect(buildConfig).toContain('if (MODULE_ENTRIES.includes(');
        // El cableado, no solo la funcion: sin quitarle el prefijo al par de
        // argumentos, path.relative devuelve la ruta entera y ninguna de las dos
        // exclusiones cuadra (el fallo que solo se veia en CI, con Node 20).
        expect(buildConfig).toContain(
            'path.relative(sinPrefijoExtendido(src), sinPrefijoExtendido(candidate))',
        );
        // Salida estable: el provider nativo resuelve por ruta, no por hash.
        expect(buildConfig).toContain("outDir: 'dist',");
        expect(buildConfig).toContain('emptyOutDir: true');
        expect(buildConfig).toContain('assetsInlineLimit: 0');
        expect(buildConfig).toContain("entryFileNames: 'assets/[name].js'");
        // Lo que el runtime pide por ruta (audioWorklet.addModule, wasm).
        expect(buildConfig).toContain("'js', 'css', 'assets', 'wasm', 'data', 'resources', 'schemas'");
        // El dev server reutiliza la raiz y no arrastra el plugin de copia.
        expect(devConfig).toContain('port: 5311');
    });

    it('el filtro de copia se salta el prefijo que Node 20 le pone a fs.cpSync', async () => {
        // MEDIDO con Node 20.19.5 y Node 24.21.0 sobre el mismo arbol: el
        // `filter` de fs.cpSync recibe las rutas con el prefijo de longitud
        // extendida \\\\?\\ en Node 20 y sin el en Node 24. Si no se quita,
        // path.relative no encuentra camino comun y devuelve la ruta ENTERA en vez
        // de una relativa, con lo que MODULE_ENTRIES y STATIC_EXCLUDE dejan de
        // coincidir y keyboard.js y fit-stage.js acaban CRUDOS en dist/ con sus
        // bare imports @abdsynths/* sin resolver.
        //
        // Sin este test el fallo solo se ve en CI: quien empaqueta en local corre
        // con Node 24 y no lo reproduce, que es justo lo que le pasaba a este job.
        const { sinPrefijoExtendido } = await import('../vite.build.config.js');

        const base = 'D:\\a\\WebUI\\js';
        const prefijada = '\\\\?\\D:\\a\\WebUI\\js\\keyboard.js';
        const normal = 'D:\\a\\WebUI\\js\\keyboard.js';

        // Sin prefijo, la ruta no se toca: asi llega en Node 24.
        expect(sinPrefijoExtendido(base)).toBe(base);
        // Con prefijo, se quita el \\\\?\\ y nada mas.
        expect(sinPrefijoExtendido(prefijada)).toBe(normal);
        // Y lo que importa: la relativa que sale de ahi es la que el filtro
        // compara contra MODULE_ENTRIES, ya con el separador normalizado.
        //
        // `path.win32` y no el `path` del host. MEDIDO: con `path.relative` a pelo
        // este test pasaba en Windows y salia en ROJO en ubuntu, que es donde corre
        // webui-ci.yml —linux no trata la barra invertida como separador, no
        // encuentra camino comun y devuelve la ruta ENTERA, que es exactamente el
        // fallo que el filtro existe para evitar—. El fixture simula rutas de
        // Windows, asi que el modulo de path tiene que ser el de Windows, y el test
        // deja de depender del sistema que lo ejecute.
        const rel = path.win32.relative(sinPrefijoExtendido(base), sinPrefijoExtendido(prefijada))
            .split(path.win32.sep).join('/');
        expect(rel).toBe('keyboard.js');
    });

    it('el runner invoca vite y verifica el bundle resultante', () => {
        // Vite por su entrada JS (no por el shim de npx): sin shell ni PATH de por medio.
        expect(runner).toContain("const viteArgs = ['build', '--config', 'vite.build.config.js'];");
        expect(runner).toContain("'bin', 'vite.js'");
        // Chequeo 1: ningun bare import @abdsynths/* sobrevive al bundle.
        expect(runner).toContain('@abdsynths');
        // Chequeo 2: el keybed compartido esta DENTRO (no solo referenciado).
        expect(runner).toContain('kbd-keys-wrapper');
        // Chequeo 3: lo que Vite no puede rastrear y el runtime pide por ruta.
        expect(runner).toContain('js/dsp-processor.js');
        expect(runner).toContain('wasm/abdeep_dsp.wasm');
        expect(runner).toContain('process.exit(1)');
    });

    it('los paquetes compartidos se consumen del workspace, no vendored', () => {
        // Un `file:` a un node_modules ajeno deja el enlace apuntando a algo que no
        // existe (el import no resuelve) o a una COPIA congelada del paquete.
        expect(pkg.dependencies['@abdsynths/midi-keyb']).toBe('workspace:*');
        expect(pkg.dependencies['@abdsynths/shared']).toBe('workspace:*');

        // Si ya esta instalado, el enlace tiene que ser un symlink (no una copia).
        const link = path.join(ROOT, 'node_modules', '@abdsynths', 'midi-keyb');
        if (fs.existsSync(link)) {
            expect(fs.lstatSync(link).isSymbolicLink()).toBe(true);
        }
    });

    it('el host Zero-JUCE embebe WebUI/dist via abd_add_synth_plugin y ABDEep_EmbeddedWebUI', () => {
        expect(cmake).toContain('dry/CMakeLists.txt');
        expect(cmake).toContain('ABDEep_EmbeddedWebUI');
        expect(cmake).toContain('ABDShared::PluginWrapper');
        expect(dryCmake).toContain('ABDShared::PluginWrapper');
        expect(dryCmake).toContain('abd_add_synth_plugin(');
        expect(dryCmake).toContain('WEBUI_DIST_DIR "${ABDEEP_ROOT}/WebUI/dist"');
        expect(adapterState).toContain('getEmbeddedWebResources()');
    });

    it('dist es un artefacto: ignorado por git y generado por build.bat antes de CMake', () => {
        expect(read('.gitignore')).toContain('WebUI/dist/');
        const bundleCall = bat.indexOf('call node scripts');
        const configure = bat.indexOf('Configuring CMake');
        expect(bundleCall).toBeGreaterThan(-1);
        expect(configure).toBeGreaterThan(bundleCall);
        // Sin node el build sigue (aviso), pero el bundle se intenta siempre.
        expect(bat).toContain('where node');
    });
});

describe('contrato Zero-JUCE en dev server y PluginAdapter', () => {
    it('el dev server fija puerto 5311 con strictPort', () => {
        expect(devConfig).toContain('port: 5311');
        expect(devConfig).toContain('strictPort: true');
    });

    it('ABDEepPluginAdapter expone createPluginEngine y getPluginDescriptor sin JUCE', () => {
        expect(adapter).toContain('createPluginEngine()');
        expect(adapter).toContain('getPluginDescriptor()');
        expect(adapter).not.toContain('juce::WebBrowserComponent');
        expect(cmake).not.toContain('PluginEditor.cpp');
    });
});
