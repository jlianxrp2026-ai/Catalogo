@echo off
chcp 65001 >nul
cd /d "%~dp0"
powershell -NoProfile -Command "Start-Process -FilePath node -ArgumentList '--no-warnings','enlace.mjs' -WorkingDirectory '%~dp0.' -WindowStyle Hidden"
echo Enlace con la pagina web encendido. El registro queda en enlace.log
timeout /t 4 >nul
