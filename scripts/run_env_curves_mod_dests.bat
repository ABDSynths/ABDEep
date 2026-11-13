@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORDING ENVELOPE CURVES AND MODULATION DESTINATIONS (1.5 MINUTES)
echo ======================================================================

set PYTHONIOENCODING=utf-8
python scripts\calibration\record_env_curves_mod_dests.py

if errorlevel 1 (
    echo [ERROR] Fallo en la captura de envolventes y modulaciones.
    pause
    exit /b 1
)

echo ======================================================================
echo  ENV CURVES Y MOD DESTINATIONS GRABADOS CON EXITO!
echo ======================================================================
endlocal
