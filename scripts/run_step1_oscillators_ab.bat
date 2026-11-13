@echo off
setlocal
cd /d "%~dp0.."

echo ======================================================================
echo  Launching Step 1: Pure Oscillators A/B Suite [DCO Core and Waveforms]
echo ======================================================================
python scripts\calibration\step1_oscillators_ab.py %*

endlocal
