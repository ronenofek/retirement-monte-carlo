@echo off
setlocal enabledelayedexpansion
set PORT=5173
set URL=http://localhost:%PORT%
cd /d "%~dp0"

echo Installing/checking dependencies...
call npm install
if errorlevel 1 (
    echo npm install failed. Fix the error above and re-run this script.
    pause
    goto end
)

echo Clearing port %PORT%...
for /f "tokens=5" %%p in ('netstat -aon ^| findstr ":%PORT% " ^| findstr LISTENING') do (
    echo   killing PID %%p
    taskkill /F /PID %%p >nul 2>&1
)

echo Starting dev server...
start "Retirement MC Dev Server" cmd /k "npm run dev"

echo Waiting for server to respond on %URL% ...
set TRIES=0
:waitloop
set /a TRIES+=1
if %TRIES% GTR 60 (
    echo Server did not respond after 60 seconds. Check the server window for errors.
    goto end
)
timeout /t 1 /nobreak >nul
powershell -NoProfile -Command "try { Invoke-WebRequest -Uri '%URL%' -UseBasicParsing -TimeoutSec 1 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 goto waitloop

echo Opening browser...
start "" "%URL%"

:end
endlocal
