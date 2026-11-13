@echo off
setlocal
set "OUTDIR=%~1"
if "%OUTDIR%"=="" set "OUTDIR=%TEMP%\factory_session_test"
if not exist "%OUTDIR%" mkdir "%OUTDIR%"
if not exist "%OUTDIR%\wav" mkdir "%OUTDIR%\wav"
if not exist "%OUTDIR%\presets" mkdir "%OUTDIR%\presets"
if not exist "%OUTDIR%\session_log.json" echo {} > "%OUTDIR%\session_log.json"
echo OUTDIR: %OUTDIR%
echo WAVDIR: %OUTDIR%\wav
echo PRESETDIR: %OUTDIR%\presets
echo LOG: %OUTDIR%\session_log.json
echo.
echo ADAPTA: edita este archivo y vuelve a ejecutarlo cuando tengas tu paso de carga/grabacion.