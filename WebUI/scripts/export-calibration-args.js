/**
 * @purpose Parse command-line arguments for export-calibration-run.js.
 * Extracted from export-calibration-run.js (B9d).
 */

export function parseArgs() {
    const args = process.argv.slice(2);
    const options = {
        inputDir: 'WebUI/tmp/calibration-exports',
        outputDir: 'artifacts/calibration-runs',
        runId: '',
        ci: false,
        check: false,
        soloManifesto: false
    };

    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--input-dir' && args[i + 1]) {
            options.inputDir = args[i + 1];
            i++;
        } else if (args[i] === '--output-dir' && args[i + 1]) {
            options.outputDir = args[i + 1];
            i++;
        } else if (args[i] === '--run-id' && args[i + 1]) {
            options.runId = args[i + 1];
            i++;
        } else if (args[i] === '--ci') {
            options.ci = true;
        } else if (args[i] === '--check') {
            options.check = true;
        } else if (args[i] === '--solo-manifesto') {
            options.soloManifesto = true;
        }
    }

    return options;
}
