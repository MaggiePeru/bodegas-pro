/* Utilidades compartidas por los scripts de producción (supervisor, respaldo, restaurar). Sin dependencias raras. */
const fs = require('fs');
const path = require('path');
const API = path.join(__dirname, '..');
require('dotenv').config({ path: path.join(API, '.env'), quiet: true });

const RAIZ = path.join(API, '..', '..');
const esWindows = process.platform === 'win32';
const REGISTROS = process.env.REGISTROS_CARPETA || path.join(RAIZ, 'registros');
fs.mkdirSync(REGISTROS, { recursive: true });

/** Fecha y hora de Lima (UTC-5) como texto: 2026-12-07 21:30:05 */
const ahoraLima = () => new Date(Date.now() - 5 * 3600e3).toISOString().replace('T', ' ').slice(0, 19);

/** Escribe una línea en registros/<nombre>-AAAA-MM.log (un archivo por mes). */
function registrar(nombre, texto) {
  const mes = ahoraLima().slice(0, 7);
  const linea = `[${ahoraLima()}] ${texto}\n`;
  try { fs.appendFileSync(path.join(REGISTROS, `${nombre}-${mes}.log`), linea); } catch { /* sin disco: igual seguimos */ }
  process.stdout.write(linea);
}

/** Datos de conexión de DATABASE_URL, para pg_dump / pg_restore. */
function datosBD() {
  const url = new URL(process.env.DATABASE_URL);
  return {
    host: url.hostname, port: url.port || '5432', usuario: decodeURIComponent(url.username),
    clave: decodeURIComponent(url.password), base: url.pathname.replace(/^\//, '').split('?')[0],
  };
}

/** Ruta de un programa de PostgreSQL (pg_dump, pg_restore, psql), usando PG_BIN si está configurado. */
function programaPg(nombre) {
  const exe = esWindows ? `${nombre}.exe` : nombre;
  return process.env.PG_BIN ? path.join(process.env.PG_BIN, exe) : exe;
}

module.exports = { fs, path, API, RAIZ, REGISTROS, esWindows, ahoraLima, registrar, datosBD, programaPg };
