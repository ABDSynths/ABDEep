@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORDING HARDWARE HPF CUTOFF SWEEP (45 SECONDS)
echo ======================================================================

set PYTHONIOENCODING=utf-8
python scripts\calibration\record_hpf_sweep.py

if errorlevel 1 (
    echo [ERROR] Fallo en la captura del barrido HPF.
    pause
    exit /b 1
)

echo ======================================================================
echo  BARRIDO HPF GRABADO CON EXITO!
echo ======================================================================
endlocal
