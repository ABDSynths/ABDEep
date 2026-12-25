@echo off
setlocal

REM ABDEep — Compilacion WASM C++20 Zero-JUCE (emcmake + Ninja)
cd /d "%~dp0"

if exist "D:\desarrollos\cmake\bin\cmake.exe" set "PATH=D:\desarrollos\cmake\bin;%PATH%"

where emcmake >nul 2>&1
if not errorlevel 1 goto :EMSDK_OK

if exist "D:\desarrollos\emsdk\emsdk_env.bat" call "D:\desarrollos\emsdk\emsdk_env.bat" >nul 2>&1
if defined EMSDK if exist "%EMSDK%\emsdk_env.bat" call "%EMSDK%\emsdk_env.bat" >nul 2>&1
if exist "C:\emsdk\emsdk_env.bat" call "C:\emsdk\emsdk_env.bat" >nul 2>&1

where emcmake >nul 2>&1
if not errorlevel 1 goto :EMSDK_OK

echo [ERROR] Emscripten SDK (emcmake) no encontrado.
exit /b 1

:EMSDK_OK
set "NINJA_ARG="
if exist "D:\desarrollos\emsdk\upstream\emscripten\ninja.exe" (
    set "NINJA_ARG=-DCMAKE_MAKE_PROGRAM=D:\desarrollos\emsdk\upstream\emscripten\ninja.exe"
)

echo [ABDEep WASM] Configurando con CMake + Ninja...
call emcmake cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release %NINJA_ARG%
if errorlevel 1 goto :ERROR

echo [ABDEep WASM] Compilando target abdeep_dsp...
cmake --build build --target abdeep_dsp
if errorlevel 1 goto :ERROR

if not exist "..\WebUI\wasm\abdeep_dsp.js" (
    echo [ERROR] No se genero ..\WebUI\wasm\abdeep_dsp.js
    exit /b 1
)

echo [OK] ABDEep WASM compilado en WebUI\wasm\abdeep_dsp.js
if "%~1"=="--pause" pause
exit /b 0

:ERROR
echo [ERROR] Fallo la compilacion WASM de ABDEep.
exit /b 1
