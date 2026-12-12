@echo off
setlocal

set "PORT=%~1"
if not defined PORT set "PORT=5500"

where node >nul 2>nul
if errorlevel 1 (
    echo Node.js is required to run this local server.
    pause
    exit /b 1
)

node "%~dp0server.js" %PORT%
pause
