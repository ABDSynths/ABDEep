@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  RECORDING ARP, CHORD AND SEQUENCER VOICE ALLOCATION AUDIT (1 MINUTE)
echo ======================================================================

set PYTHONIOENCODING=utf-8
python scripts\calibration\record_arp_chord_seq_audit.py

if errorlevel 1 (
    echo [ERROR] Fallo en la captura de arpegio y acordes.
    pause
    exit /b 1
)

echo ======================================================================
echo  ARP, CHORD Y SECUENCIAS GRABADOS CON EXITO!
echo ======================================================================
endlocal
