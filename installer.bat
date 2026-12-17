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
echo Installationsprogramm wird erstellt (5-10 Minuten) ...
if exist "%USERPROFILE%\.texray\updater.key" (
  set "TAURI_SIGNING_PRIVATE_KEY=%USERPROFILE%\.texray\updater.key"
  set "CI=true"
  call npm run build -- --ci
) else (
  echo Hinweis: Noch kein Update-Schluessel - Installer ohne Update-Dateien.
  call npm run build -- --config src-tauri/tauri.ohne-updates.json
)
if errorlevel 1 goto end
echo.
echo Fertig! Das Installationsprogramm liegt hier:
explorer "%~dp0src-tauri\target\release\bundle\nsis"
:end
pause
