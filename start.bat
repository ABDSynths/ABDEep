@echo off
REM ============================================================
REM start.bat - Servidor de desarrollo local para ABDEep WebUI
REM Resuelve modulos ESM y bare imports (@abdsynths/shared, etc.)
REM Puerto: 5311
REM ============================================================

cd /d "%~dp0"

echo ============================================================
echo  Verificando contratos y registry...
echo ============================================================
call npm run generate:registry
call npm run generate:fx-contract

echo ============================================================
echo  Iniciando Vite Dev Server en Puerto 5311
echo  URL de Acceso: http://localhost:5311
echo ============================================================

cmd /c npx vite --config WebUI/vite.config.js
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo El servidor se ha detenido o no se pudo iniciar.
    pause
)
