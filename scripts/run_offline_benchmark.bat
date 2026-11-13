@echo off
setlocal enabledelayedexpansion

echo ======================================================================
echo  ABDEEP OFFLINE FORENSIC BENCHMARK RUNNER
echo  Comparando Software vs Grabaciones Reales de Hardware DeepMind 12
echo ======================================================================
echo.

echo [1/3] Evaluando Barrido VCF Cutoff (14 puntos en C2 y C4)...
python scratch\compare_vcf_offline.py
echo.

echo [2/3] Evaluando Suite Completa Step 2 (30 tomas VCF/HPF)...
python scratch\rerender_step2.py
echo.

echo [3/3] Evaluando Arpegios y Acordes (Voice Allocation)...
python scratch\evaluate_arp_chord.py
echo.

echo ======================================================================
echo  BENCHMARK OFFLINE COMPLETADO CON EXITO
echo ======================================================================
pause
