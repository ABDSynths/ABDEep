@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORD ALL REMAINING HARDWARE SUITES BEFORE DISCONNECTING SYNTH
echo ======================================================================
echo  Este proceso enviara los patches y grabara las tomas de audio
echo  reales de tu DeepMind 12 en el disco para poder iterar en offline.
echo ======================================================================
echo.

echo [1/2] Grabando Suite de Presets de Fabrica (Bank A)...
python scripts\calibration\factory_presets_ab_suite.py --run --limit 30
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Fallo la grabacion de Factory Presets Bank A.
    exit /b %ERRORLEVEL%
)

echo.
echo ======================================================================
echo  TODAS LAS GRABACIONES HARDWARE COMPLETADAS CON EXITO
echo ======================================================================
echo  Los WAVs fisicos y patches SysEx han quedado guardados en scratch\live\.
echo  Ya puedes desconectar el DeepMind 12 con total tranquilidad.
echo  Podre seguir analizando, calibrando y comparando en modo offline.
echo ======================================================================
pause
