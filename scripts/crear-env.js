// Crea apps/api/.env la primera vez, con claves secretas aleatorias (no se sobrescribe si ya existe).
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const destino = path.join(__dirname, '..', 'apps', 'api', '.env');
if (fs.existsSync(destino)) process.exit(0);
const ejemplo = fs.readFileSync(path.join(__dirname, '..', 'apps', 'api', '.env.example'), 'utf8');
const azar = () => crypto.randomBytes(48).toString('hex');
const contenido = ejemplo
  .replace(/JWT_ACCESS_SECRET=.*/, `JWT_ACCESS_SECRET="${azar()}"`)
  .replace(/JWT_REFRESH_SECRET=.*/, `JWT_REFRESH_SECRET="${azar()}"`);
fs.writeFileSync(destino, contenido);
console.log('> Se creó apps/api/.env con claves secretas nuevas.');
