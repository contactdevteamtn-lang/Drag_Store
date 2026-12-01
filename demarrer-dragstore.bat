@echo off
rem Starts the DragStore Pro server (API + built interface) on this PC.
rem Prerequisites: Node.js 24+, "npm ci --omit=dev" in backend, "npm run build" in DragStore-Pro,
rem and backend\.env configured (MONGODB_URI is required).
title DragStore Pro
cd /d "%~dp0backend"
if not exist node_modules (
  echo Installation des dependances du serveur...
  call npm ci --omit=dev || goto :error
)
if not exist "..\DragStore-Pro\dist\index.html" (
  echo L'interface n'est pas construite : lancez "npm run build" dans DragStore-Pro.
  goto :error
)
call npm start
goto :eof

:error
echo.
echo Echec du demarrage. Voir le README.
pause
