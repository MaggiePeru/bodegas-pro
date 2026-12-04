@echo off
chcp 65001 >nul
title Bodegas Pro
cd /d "%~dp0"
echo.
echo  ==========================================
echo     BODEGAS PRO - Iniciando el sistema
echo  ==========================================
echo.

where node >nul 2>nul || (echo [!] Falta Node.js. Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a abrir este archivo. & pause & exit /b 1)
node -e "const[a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=12)||(a===20&&b>=19)?0:1)" || (echo. & echo [!] Tu Node.js es muy antiguo. Instala la version LTS actual desde https://nodejs.org & echo     ^(cierra esta ventana, instala, reinicia la computadora y vuelve a abrir iniciar.bat^) & echo. & node -v & pause & exit /b 1)
where docker >nul 2>nul || (echo [!] Falta Docker Desktop. Instalalo desde https://www.docker.com/products/docker-desktop y abrelo antes de continuar. & pause & exit /b 1)

echo [1/5] Encendiendo la base de datos...
docker compose up -d || (echo. & echo [!] No se pudo encender la base de datos. & echo     - Si dice "port is already allocated": otro programa usa el puerto 55432. & echo     - Si no: abre Docker Desktop y espera a que diga "Engine running". & pause & exit /b 1)
:esperar
docker compose exec -T db pg_isready -U postgres >nul 2>nul || (timeout /t 2 >nul & goto esperar)

set /p VERSION=<VERSION
if not exist node_modules\.instalado-%VERSION% (
  echo [2/5] Instalando el programa version %VERSION% ^(la primera vez o al actualizar, puede tardar unos minutos^)...
  call npm install || (echo. & echo [!] Fallo la instalacion. Lee el mensaje de arriba ^(o mandaselo a soporte^) y vuelve a abrir iniciar.bat. & pause & exit /b 1)
  echo ok> node_modules\.instalado-%VERSION%
) else (
  echo [2/5] Programa ya instalado ^(version %VERSION%^).
)

echo [3/5] Preparando las tablas y reglas de seguridad...
call npm run preparar || (pause & exit /b 1)

if not exist apps\web\dist\.compilado-%VERSION% (
  echo [4/5] Preparando la pantalla ^(la primera vez o al actualizar^)...
  call npm run compilar || (pause & exit /b 1)
  echo ok> apps\web\dist\.compilado-%VERSION%
) else (
  echo [4/5] Pantalla lista.
)

echo [5/5] Abriendo Bodegas Pro en el navegador...
start "" http://localhost:3000
call npm run iniciar
pause
