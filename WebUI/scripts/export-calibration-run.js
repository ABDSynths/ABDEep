// WebUI/scripts/export-calibration-run.js
// CL-13.1: Copia JSON/CSV/SYX a artifacts/calibration-runs/, valida presencia mínima y escribe un manifest.json
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { parseArgs } from './export-calibration-args.js';
import { generatePdfReport } from './export-calibration-pdf.js';

// jspdf es una dependencia CJS que solo hace falta si hay que emitir PDFs: se
// carga bajo demanda con un require real (que en ESM sigue existiendo).
const require = createRequire(import.meta.url);

function verifyManifestOnly(outputDirResolved) {
    if (!fs.existsSync(outputDirResolved)) {
        console.log(`[CalibrationExporterCLI] Directorio ausente (${outputDirResolved}): nada que comprobar.`);
        return 0;
    }
    const entries = fs.readdirSync(outputDirResolved).filter((f) => f !== '.gitkeep');
    const manifestPath = path.join(outputDirResolved, 'manifest.json');
    if (!fs.existsSync(manifestPath)) {
        if (entries.length === 0) {
            console.log(`[CalibrationExporterCLI] Directorio vacio (${outputDirResolved}): nada que comprobar.`);
            return 0;
        }
        console.error(`[Error] Falta manifest.json en ${outputDirResolved}, pero hay ficheros: ${entries.join(', ')}`);
        return 1;
    }
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const declared = new Set(Array.isArray(manifest.files) ? manifest.files : []);
    const actual = new Set(entries.filter((f) => f !== 'manifest.json'));
    const missing = [...declared].filter((f) => !actual.has(f));
    const extra = [...actual].filter((f) => !declared.has(f));
    if (missing.length > 0 || extra.length > 0) {
        if (missing.length > 0) { console.error(`[Error] Declarados en manifest.json y ausentes: ${missing.join(', ')}`); }
        if (extra.length > 0) { console.error(`[Error] Presentes en disco y no declarados en manifest.json: ${extra.join(', ')}`); }
        return 1;
    }
    console.log(`[CalibrationExporterCLI] OK — manifest.json refleja exactamente ${actual.size} fichero(s).`);
    return 0;
}

function run() {
    const options = parseArgs();
    console.log('[CalibrationExporterCLI] Running with configuration:', options);

    const outputDirResolved = path.resolve(options.outputDir);
    if (options.soloManifesto || options.check) {
        process.exit(verifyManifestOnly(outputDirResolved));
    }

    const inputDirResolved = path.resolve(options.inputDir);

    if (!fs.existsSync(inputDirResolved)) {
        console.error(`[Error] Input directory does not exist: ${inputDirResolved}`);
        process.exit(1);
    }

    // Crear output dir si no existe
    if (!fs.existsSync(outputDirResolved)) {
        fs.mkdirSync(outputDirResolved, { recursive: true });
    }

    // Leer todos los archivos del directorio de entrada
    const files = fs.readdirSync(inputDirResolved);
    console.log(`[CalibrationExporterCLI] Found ${files.length} files in input directory.`);

    // Si no hay archivos, fallar si estamos en CI
    if (files.length === 0) {
        if (options.ci) {
            console.error('[Error] No files found in input directory, failing CI run.');
            process.exit(1);
        } else {
            console.log('[CalibrationExporterCLI] No files to process.');
            process.exit(0);
        }
    }

    const processedFiles = [];
    let foundJson = false;
    let foundCsv = false;
    let detectedRunId = options.runId || null;

    // Filtrar y copiar archivos
    files.forEach((file) => {
        const ext = path.extname(file).toLowerCase();
        if (ext === '.json' || ext === '.csv' || ext === '.syx') {
            const srcPath = path.join(inputDirResolved, file);

            // Intentar extraer run-id si no se provee uno
            if (!detectedRunId) {
                const match = file.match(/cal_report_([a-zA-Z0-9_\-]+)_/);
                if (match) {
                    detectedRunId = match[1];
                }
            }

            // Nombre final para el archivo, sanitizado
            const destPath = path.join(outputDirResolved, file);
            fs.copyFileSync(srcPath, destPath);
            processedFiles.push(file);

            if (ext === '.json') { foundJson = true; }
            if (ext === '.csv') { foundCsv = true; }
        }
    });

    // Validaciones mínimas
    if (options.ci && !foundJson && !foundCsv) {
        console.error('[Error] No valid JSON or CSV reports were processed.');
        process.exit(1);
    }

    // Generar PDF resumen si hay archivos JSON con datos
    const pdfPaths = generatePdfReport(outputDirResolved, processedFiles, detectedRunId);
    processedFiles.push(...pdfPaths);

    // Crear manifest.json con checksums / metadatos del run
    const manifestPath = path.join(outputDirResolved, 'manifest.json');
    const manifest = {
        exportedAt: new Date().toISOString(),
        schemaVersion: 1,
        schema_version: '1.0.0',
        runId: detectedRunId || 'unknown-run',
        files: processedFiles,
        environment: options.ci ? 'CI' : 'local'
    };

    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    console.log(`[CalibrationExporterCLI] Success! Exported manifest and ${processedFiles.length} files to ${outputDirResolved}`);
}

// Solo cuando se ejecuta `node WebUI/scripts/export-calibration-run.js`.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    run();
}
