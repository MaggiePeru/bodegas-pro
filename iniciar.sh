#!/usr/bin/env bash
# Bodegas Pro - inicio en Mac o Linux:  ./iniciar.sh
set -e
cd "$(dirname "$0")"
echo "=== BODEGAS PRO - Iniciando el sistema ==="
command -v node >/dev/null || { echo "Falta Node.js (https://nodejs.org, versión LTS)."; exit 1; }
node -e "const[a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=12)||(a===20&&b>=19)?0:1)" || { echo "Tu Node.js ($(node -v)) es muy antiguo. Instala la versión LTS actual desde https://nodejs.org"; exit 1; }
command -v docker >/dev/null || { echo "Falta Docker (https://www.docker.com)."; exit 1; }

echo "[1/5] Encendiendo la base de datos..."
docker compose up -d
until docker compose exec -T db pg_isready -U postgres >/dev/null 2>&1; do sleep 2; done

VERSION=$(tr -d "\r\n" < VERSION)
if [ ! -f "node_modules/.instalado-$VERSION" ]; then echo "[2/5] Instalando versión $VERSION..."; npm install && echo ok > "node_modules/.instalado-$VERSION"; else echo "[2/5] Programa ya instalado."; fi
echo "[3/5] Preparando tablas y reglas de seguridad..."; npm run preparar
if [ ! -f "apps/web/dist/.compilado-$VERSION" ]; then echo "[4/5] Preparando la pantalla..."; npm run compilar && echo ok > "apps/web/dist/.compilado-$VERSION"; else echo "[4/5] Pantalla lista."; fi
echo "[5/5] Listo: abre http://localhost:3000"
( sleep 4; (xdg-open http://localhost:3000 || open http://localhost:3000) >/dev/null 2>&1 ) &
npm run iniciar
