@echo off
cd /d "%~dp0"
set "PATH=%PATH%;%ProgramFiles%\nodejs;%APPDATA%\npm;%USERPROFILE%\.cargo\bin"
where npm >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js wurde nicht gefunden.
  echo Bitte zuerst setup.bat ausfuehren. Falls du das schon getan hast:
  echo Fenster schliessen, ab- und wieder anmelden ^(oder neu starten^) und nochmals versuchen.
  echo.
  pause
  exit /b 1
)
echo TexRay wird gestartet. Beim ersten Mal wird kompiliert, das dauert ein paar Minuten ...
call npm run dev
pause
