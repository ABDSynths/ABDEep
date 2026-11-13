@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORDING UNISON MODES AND DETUNE SPREAD SWEEP (1 MINUTE)
echo ======================================================================

set PYTHONIOENCODING=utf-8
python scripts\calibration\record_unison_sweep.py

if errorlevel 1 (
    echo [ERROR] Fallo en la captura de unison.
    pause
    exit /b 1
)

echo ======================================================================
echo  UNISON GRABADO CON EXITO!
echo ======================================================================
endlocal
