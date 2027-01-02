@echo off
cd /d "%~dp0"
if not exist node_modules\puppeteer-core call npm ci --no-fund --no-audit || goto :end
call npm run build || goto :end
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:5070"
node dist\server.mjs
:end
pause
