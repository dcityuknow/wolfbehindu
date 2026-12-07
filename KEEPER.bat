@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js is not installed. Download the LTS version at https://nodejs.org and run again. & pause & exit /b 1)
if not exist node_modules (echo Run CHAY.bat once first ^(it installs the packages and deploys the contracts^), then run KEEPER.bat. & pause & exit /b 1)
node scripts\keeper.mjs %*
pause
