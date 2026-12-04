@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\build-exe.ps1"
if errorlevel 1 (
  echo.
  echo Sborka zavershilas s oshibkoi. Proverte chto ustanovleny Node.js, Rust (MSVC) i C++ Build Tools.
  pause
  exit /b 1
)
echo.
echo Gotovo! Otkroite papku release\ dlya zapuska AshenCovenant.exe
pause
