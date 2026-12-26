@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js from https://nodejs.org first, then run this again. & pause & exit /b 1)
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:3000"
node server.js
pause
