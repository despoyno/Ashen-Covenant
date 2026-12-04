$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent $PSScriptRoot
Set-Location $RootDir

Write-Host "=== Пепел Завета — Сборка Windows .exe ===" -ForegroundColor Yellow

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Host "[Ошибка] Не найден Node.js. Установите Node.js 20+ с https://nodejs.org/" -ForegroundColor Red
  exit 1
}

if (-not (Get-Command cargo -ErrorAction SilentlyContinue)) {
  Write-Host "[Ошибка] Не найден Rust / Cargo. Установите rustup (MSVC): https://rustup.rs/" -ForegroundColor Red
  exit 1
}

if (-not (Test-Path "node_modules")) {
  Write-Host "Установка npm-зависимостей..." -ForegroundColor Cyan
  npm install
}

node scripts/build-exe.mjs
if ($LASTEXITCODE -ne 0) {
  Write-Host "[Ошибка] Сборка завершилась с ошибкой." -ForegroundColor Red
  exit $LASTEXITCODE
}

Write-Host ""
Write-Host "Готово! Файлы .exe находятся в папке: $RootDir\release" -ForegroundColor Green
