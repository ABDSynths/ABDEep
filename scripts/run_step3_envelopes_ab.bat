@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  Launching Step 3: Envelopes ADSR and VCA Dynamics Forensic A/B Suite
echo ======================================================================
python scripts\calibration\step3_envelopes_ab.py %*
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Step 3 execution failed with error code %ERRORLEVEL%.
    exit /b %ERRORLEVEL%
)

echo.
echo [DONE] Step 3 completed successfully.
pause
