@echo off
setlocal enabledelayedexpansion

echo ======================================================================
echo  ABDEEP OFFLINE HARDWARE PARITY CI REGRESSION RUNNER
echo ======================================================================

set REPO_ROOT=%~dp0..
cd /d "%REPO_ROOT%"

echo [1/3] Running C++ Engine Unit Tests...
build\ABDEep_UnitTests_artefacts\Release\ABDEep_UnitTests.exe
if %ERRORLEVEL% neq 0 (
    echo [ERROR] C++ Unit Tests failed with exit code %ERRORLEVEL%
    exit /b 1
)

echo.
echo [2/3] Running WebUI Vitest Contract Tests...
call npm run test
if %ERRORLEVEL% neq 0 (
    echo [ERROR] WebUI tests failed with exit code %ERRORLEVEL%
    exit /b 1
)

echo.
echo [3/3] Running Hardware Parity Regression Suite (Offline)...
python scripts\test_offline_hardware_parity.py
if %ERRORLEVEL% neq 0 (
    echo [ERROR] Hardware parity regression failed with exit code %ERRORLEVEL%
    exit /b 1
)

echo.
echo ======================================================================
echo  ALL CI SUITES PASSED (100%% GREEN)
echo ======================================================================
exit /b 0
