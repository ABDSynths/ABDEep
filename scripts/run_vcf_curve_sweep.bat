@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORDING HARDWARE VCF CUTOFF CALIBRATION SWEEP (1 MINUTE)
echo ======================================================================

set PYTHONIOENCODING=utf-8
python scripts\calibration\record_vcf_sweep.py

if errorlevel 1 (
    echo [ERROR] Fallo en la captura del barrido VCF.
    pause
    exit /b 1
)

echo ======================================================================
echo  BARRIDO VCF GRABADO CON EXITO!
echo ======================================================================
endlocal
