@echo off
cd /d "%~dp0"
echo.
echo  Auto-sync do GitHub ativo.
echo  Qualquer alteracao sera enviada automaticamente (~10s de atraso).
echo  Feche esta janela para parar.
echo.
node sync.js
pause
