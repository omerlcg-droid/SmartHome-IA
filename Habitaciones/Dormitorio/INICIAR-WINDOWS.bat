@echo off
setlocal
cd /d "%~dp0"
set PORT=5500

echo =====================================================
echo  SmartHome IA - Dormitorio inteligente
echo =====================================================
echo.

where py >nul 2>nul
if %errorlevel%==0 goto use_py
where python >nul 2>nul
if %errorlevel%==0 goto use_python

echo ERROR: No se encontro Python.
echo Instala Python 3 y habilita la opcion "Add Python to PATH".
echo.
pause
exit /b 1

:use_py
echo Servidor local: http://localhost:%PORT%
echo Para detenerlo, presiona Ctrl + C.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"
py -m http.server %PORT%
goto end

:use_python
echo Servidor local: http://localhost:%PORT%
echo Para detenerlo, presiona Ctrl + C.
start "" cmd /c "timeout /t 2 /nobreak >nul & start http://localhost:%PORT%"
python -m http.server %PORT%

:end
pause
endlocal
