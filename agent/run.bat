@echo off
setlocal
title PosYard Print Agent
cd /d "%~dp0"

echo ================================================
echo   PosYard Local Print Agent - Quick Start
echo ================================================
echo.

if exist "app_env\Scripts\python.exe" goto RUN_AGENT

echo Virtual environment not found. Running setup first...
echo.
call "%~dp0setup_and_run.bat"
goto END

:RUN_AGENT
echo Starting PosYard Print Agent...
"app_env\Scripts\python.exe" main.py
if errorlevel 1 (
    echo.
    echo [ERROR] Print Agent stopped with an error.
)

:END
echo.
pause
