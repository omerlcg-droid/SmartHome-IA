@echo off
setlocal
cd /d "%~dp0"

echo =====================================================
echo  SmartHome IA - Vite
echo =====================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo ERROR: Node.js no esta instalado o no esta agregado al PATH.
  echo Instala Node.js 18 o superior y vuelve a ejecutar este archivo.
  pause
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo ERROR: npm no esta disponible.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Instalando dependencias del proyecto...
  call npm install
  if errorlevel 1 (
    echo ERROR: No se pudieron instalar las dependencias.
    pause
    exit /b 1
  )
)

echo Iniciando Vite en http://localhost:5173
echo Abre el dormitorio directamente con: npm run dev:dormitorio
echo Para detener el servidor, presiona Ctrl + C.
echo.
call npm run dev
pause
endlocal
