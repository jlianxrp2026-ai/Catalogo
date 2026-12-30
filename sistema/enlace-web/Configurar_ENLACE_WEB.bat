@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo   CONECTAR CON LA PAGINA WEB
echo ==============================================
node --no-warnings enlace.mjs --configurar
if not errorlevel 1 call "%~dp0Iniciar_ENLACE_WEB.bat"
echo.
pause
