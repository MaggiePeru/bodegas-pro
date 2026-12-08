/**
 * COPIA DE SEGURIDAD de la base de datos (Windows la ejecuta sola todos los días).
 * - Crea respaldos/bodegas-AAAA-MM-DD_HHMM.dump con pg_dump y comprueba que se puede leer.
 * - Si RESPALDO_COPIA está configurado (OneDrive, USB...), deja otra copia ahí.
 * - Borra los respaldos de más de RESPALDO_DIAS días (por defecto 30), pero siempre conserva los 7 más recientes.
 * Uso manual:  node scripts/respaldo.js            (o con --motivo antes-de-actualizar)
 */
const { spawnSync } = require('child_process');
const { fs, path, RAIZ, ahoraLima, registrar, datosBD, programaPg } = require('./comun');

const log = (t) => registrar('respaldos', t);
const CARPETA = process.env.RESPALDO_CARPETA || path.join(RAIZ, 'respaldos');
const COPIA = (process.env.RESPALDO_COPIA || '').trim();
const DIAS = Number(process.env.RESPALDO_DIAS || 30);
const MINIMO = 7;
const PATRON = /^bodegas-\d{4}-\d{2}-\d{2}_\d{4}.*\.dump$/;

function limpiar(carpeta) {
  let archivos;
  try { archivos = fs.readdirSync(carpeta).filter((f) => PATRON.test(f)).sort().reverse(); } catch { return; }
  const limite = Date.now() - DIAS * 86400e3;
  archivos.slice(MINIMO).forEach((f) => {
    const ruta = path.join(carpeta, f);
    try { if (fs.statSync(ruta).mtimeMs < limite) { fs.unlinkSync(ruta); log(`Borrado por antiguo: ${ruta}`); } } catch { /* */ }
  });
}

function respaldar(motivo = '') {
  const bd = datosBD();
  fs.mkdirSync(CARPETA, { recursive: true });
  const sello = ahoraLima().replace(' ', '_').replace(/:/g, '').slice(0, 15); // 2026-12-07_2130
  const nombre = `bodegas-${sello}${motivo ? '-' + motivo.replace(/[^a-z0-9-]/gi, '') : ''}.dump`;
  const destino = path.join(CARPETA, nombre);
  const temporal = destino + '.parcial';
  const env = { ...process.env, PGPASSWORD: bd.clave };
  const r = spawnSync(programaPg('pg_dump'), ['-h', bd.host, '-p', bd.port, '-U', bd.usuario, '-d', bd.base, '-Fc', '-Z', '6', '--exclude-schema=practica', '-f', temporal], { env, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) {
    try { fs.unlinkSync(temporal); } catch { /* */ }
    throw new Error(`pg_dump falló: ${(r.stderr || r.error?.message || '').trim()}`);
  }
  // Comprobar que el archivo es un respaldo legible antes de darlo por bueno
  const v = spawnSync(programaPg('pg_restore'), ['-l', temporal], { encoding: 'utf8', windowsHide: true });
  if (v.status !== 0) throw new Error(`El respaldo quedó dañado: ${(v.stderr || '').trim()}`);
  fs.renameSync(temporal, destino);
  const mb = (fs.statSync(destino).size / 1048576).toFixed(2);
  log(`OK: ${destino} (${mb} MB)`);
  if (COPIA) {
    try {
      fs.mkdirSync(COPIA, { recursive: true });
      fs.copyFileSync(destino, path.join(COPIA, nombre));
      log(`Copia extra: ${path.join(COPIA, nombre)}`);
      limpiar(COPIA);
    } catch (e) { log(`AVISO: no se pudo copiar a ${COPIA} (${e.message}). El respaldo local sí se hizo.`); }
  }
  limpiar(CARPETA);
  return destino;
}

module.exports = { respaldar, CARPETA, COPIA, PATRON };

if (require.main === module) {
  const i = process.argv.indexOf('--motivo');
  try { respaldar(i > 0 ? process.argv[i + 1] : ''); process.exit(0); }
  catch (e) { log(`ERROR: ${e.message}`); process.exit(1); }
}
