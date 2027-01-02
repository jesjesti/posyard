@echo off
title PosYard Print Agent - Setup & Run
cd /d "%~dp0"

echo ================================================
echo   PosYard Local Print Agent - Setup (Windows)
echo ================================================

where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not in PATH.
    echo Please install Python 3 from https://www.python.org/downloads/
    echo IMPORTANT: Check "Add Python to PATH" during installation.
    pause
    exit /b 1
)

if not exist "app_env\Scripts\python.exe" (
    echo [1/3] Creating virtual environment...
    python -m venv app_env
    if errorlevel 1 (
        echo [ERROR] Failed to create virtual environment.
        pause
        exit /b 1
    )
)

echo [2/3] Installing required packages...
"app_env\Scripts\python.exe" -m pip install --upgrade pip >nul 2>&1
"app_env\Scripts\pip.exe" install -r requirements-common.txt -r requirements-windows.txt
if errorlevel 1 (
    echo [ERROR] Failed to install dependencies. Check your internet connection.
    pause
    exit /b 1
)

echo [3/3] Starting PosYard Print Agent...
"app_env\Scripts\python.exe" main.py
pause
