@echo off
cd /d "%~dp0"
if exist node_modules\electron\path.txt goto :start
where node >nul 2>nul || (echo Install Node.js from https://nodejs.org first, then open this again. & goto :end)
echo The overlay needs Electron, a free download of about 160 MB.
echo It takes up about 375 MB in this folder.
choice /m "Download it now"
if errorlevel 2 exit /b
call npm ci --no-fund --no-audit || goto :fail
node node_modules\electron\install.js || goto :fail
:start
start "" node_modules\electron\dist\electron.exe .
exit /b
:fail
echo The download didn't finish. Check your connection and try again.
:end
pause
