@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  Launching Step 4: LFOs and Analog Voice Drift Forensic A/B Suite
echo ======================================================================
python scripts\calibration\step4_lfo_drift_ab.py %*
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Step 4 execution failed with error code %ERRORLEVEL%.
    exit /b %ERRORLEVEL%
)

echo.
echo [DONE] Step 4 completed successfully.
pause
