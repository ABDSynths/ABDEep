@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORDING HARDWARE VCF RESONANCE SWEEP (1 MINUTE)
echo ======================================================================

set PYTHONIOENCODING=utf-8
python scripts\calibration\record_res_sweep.py

if errorlevel 1 (
    echo [ERROR] Fallo en la captura del barrido de resonancia.
    pause
    exit /b 1
)

echo ======================================================================
echo  BARRIDO RESONANCIA GRABADO CON EXITO!
echo ======================================================================
endlocal
