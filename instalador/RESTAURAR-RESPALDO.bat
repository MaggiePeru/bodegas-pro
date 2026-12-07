@echo off
rem Bodegas Pro - abre bodegas.ps1 con permiso de administrador (accion: Restaurar)
setlocal
title Bodegas Pro
cd /d "%~dp0"
net session >nul 2>&1
if errorlevel 1 (
  echo Pidiendo permiso de administrador...
  powershell -NoProfile -Command "Start-Process -FilePath '%~f0' -Verb RunAs"
  exit /b
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0bodegas.ps1" -Accion Restaurar
