@echo off
setlocal
chcp 65001 > nul
cls

echo ======================================================================
echo  ABDEEP OFFLINE FACTORY PRESETS BENCHMARK
echo  Evaluando 30 Presets de Fabrica vs Grabaciones Reales del DeepMind 12
echo ======================================================================
echo.

python "%~dp0..\scratch\evaluate_factory_ab_offline.py"
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Fallo al evaluar los presets de fabrica.
    pause
    exit /b %errorlevel%
)

echo.
echo ======================================================================
echo  EVALUACION DE PRESETS COMPLETADA CON EXITO
echo ======================================================================
pause
