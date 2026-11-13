@echo off
setlocal
chcp 65001 > nul
cls

echo ======================================================================
echo  ABDEEP OFFLINE EVALUATION: ENVELOPES, LFOS ^& MODULATION MATRIX
echo  Comparando Software vs Grabaciones Reales del DeepMind 12
echo ======================================================================
echo.

python "%~dp0..\scratch\evaluate_envs_lfos_matrix.py"
if %errorlevel% neq 0 (
    echo.
    echo [ERROR] Fallo al ejecutar la evaluacion offline.
    pause
    exit /b %errorlevel%
)

echo.
echo ======================================================================
echo  EVALUACION COMPLETADA CON EXITO
echo ======================================================================
pause
