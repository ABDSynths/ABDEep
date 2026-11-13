@echo off
setlocal
cd /d "%~dp0\.."

echo ======================================================================
echo  Launching Step 2: VCF and HPF Analog Filters Forensic A/B Suite
echo ======================================================================
python scripts\calibration\step2_filters_ab.py %*
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Step 2 execution failed with error code %ERRORLEVEL%.
    exit /b %ERRORLEVEL%
)

echo.
echo [DONE] Step 2 completed successfully.
pause
