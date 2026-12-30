@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo   ENLACE CON LA PAGINA WEB - CONFIGURAR
echo ==============================================
echo.
node --no-warnings enlace.mjs --configurar
echo.
pause
