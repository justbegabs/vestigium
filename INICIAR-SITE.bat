@echo off
cd /d "%~dp0"
if not exist ".env" (
  echo.
  echo  ATENCAO: arquivo .env nao encontrado!
  echo  Copie .env.example para .env e coloque seu token do Mercado Pago.
  echo.
  pause
  exit /b 1
)
echo.
echo  ENIGMAS rodando em http://localhost:8000
echo  Feche esta janela para parar o site.
echo.
start "" http://localhost:8000
node server.js
pause
