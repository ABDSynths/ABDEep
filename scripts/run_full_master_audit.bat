@echo off
setlocal
chcp 65001 > nul
cls

echo ======================================================================
echo  ABDEEP MASTER FORENSIC AUDIT (ULTIMA BATIDA COMPLETA OFFLINE)
echo  Comparando Software vs Grabaciones Reales del DeepMind 12
echo ======================================================================
echo.

echo ----------------------------------------------------------------------
echo [1/2] Auditoria Envolventes, LFOs y Matriz de Modulacion...
echo ----------------------------------------------------------------------
python "%~dp0..\scratch\evaluate_envs_lfos_matrix.py"
if %errorlevel% neq 0 (
    echo [ERROR] Fallo en la evaluacion de envolventes y matriz.
    pause
    exit /b %errorlevel%
)

echo.
echo ----------------------------------------------------------------------
echo [2/2] Benchmark de Filtros VCF/HPF y Asignacion de Voces (Arp/Acordes)...
echo ----------------------------------------------------------------------
python "%~dp0..\scratch\compare_vcf_offline.py"
python "%~dp0..\scratch\rerender_step2.py"
python "%~dp0..\scratch\evaluate_arp_chord.py"

echo.
echo ======================================================================
echo  BATIDA COMPLETA FINALIZADA CON EXITO
echo ======================================================================
pause
