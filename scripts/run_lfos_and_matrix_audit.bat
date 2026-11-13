@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORDING LFO 1/2 AND COMPLETE MOD MATRIX DESTINATIONS SWEEP
echo ======================================================================

set PYTHONIOENCODING=utf-8
python scripts\calibration\record_lfos_and_matrix_audit.py

if errorlevel 1 (
    echo [ERROR] Fallo en la captura de LFOs y matriz.
    pause
    exit /b 1
)

echo ======================================================================
echo  LFO 1/2 Y MOD MATRIX GRABADOS CON EXITO!
echo ======================================================================
endlocal
