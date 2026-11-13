@echo off
setlocal
cd /d "%~dp0.."

if "%~1"=="" (
    echo ======================================================================
    echo  Launching Factory Presets A/B Suite ^(30 Presets x 3 Notes, Dry/No-FX^)
    echo ======================================================================
    python scripts\calibration\factory_presets_ab_suite.py --run
) else (
    python scripts\calibration\factory_presets_ab_suite.py %*
)

endlocal
