@echo off
title PosYard Print Agent
cd /d "%~dp0"

echo ================================================
echo   PosYard Local Print Agent - Quick Start
echo ================================================

if exist "app_env\Scripts\python.exe" (
    "app_env\Scripts\python.exe" main.py
) else (
    echo Virtual environment not found. Running setup first...
    call setup_and_run.bat
)
pause
