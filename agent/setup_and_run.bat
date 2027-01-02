@echo off
setlocal
title PosYard Print Agent - Setup and Run
cd /d "%~dp0"

echo ================================================
echo   PosYard Local Print Agent - Setup Windows
echo ================================================
echo.

set "PY_CMD="

python --version >nul 2>&1
if not errorlevel 1 set "PY_CMD=python"

if defined PY_CMD goto FOUND_PY
py -3 --version >nul 2>&1
if not errorlevel 1 set "PY_CMD=py -3"

if defined PY_CMD goto FOUND_PY
python3 --version >nul 2>&1
if not errorlevel 1 set "PY_CMD=python3"

if defined PY_CMD goto FOUND_PY
echo [ERROR] Python 3 is not installed or not in PATH.
echo Please install Python 3 from https://www.python.org/downloads/
echo IMPORTANT: Check "Add Python to PATH" during installation.
echo.
pause
exit /b 1

:FOUND_PY
echo Using Python: %PY_CMD%
%PY_CMD% --version
echo.

if exist "app_env\Scripts\python.exe" goto INSTALL_DEPS

echo [1/3] Creating virtual environment...
%PY_CMD% -m venv app_env
if errorlevel 1 (
    echo [ERROR] Failed to create virtual environment.
    echo.
    pause
    exit /b 1
)
echo.

:INSTALL_DEPS
echo [2/3] Installing required packages...
"app_env\Scripts\python.exe" -m pip install --upgrade pip
if errorlevel 1 (
    echo [WARN] Could not upgrade pip, continuing...
)
"app_env\Scripts\python.exe" -m pip install -r requirements-common.txt -r requirements-windows.txt
if errorlevel 1 (
    echo [ERROR] Failed to install dependencies. Check your internet connection.
    echo.
    pause
    exit /b 1
)
echo.

echo [3/3] Starting PosYard Print Agent...
"app_env\Scripts\python.exe" main.py
if errorlevel 1 (
    echo.
    echo [ERROR] Print Agent stopped with an error.
)
echo.
pause
