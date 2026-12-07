/**
 * RESTAURAR una copia de seguridad (por ejemplo, si se dañó el disco y se reinstaló el sistema).
 * ¡Reemplaza TODOS los datos actuales por los del respaldo elegido! Antes saca un respaldo de seguridad del estado actual.
 * Debe correr con el sistema DETENIDO (RESTAURAR.bat lo detiene y lo vuelve a iniciar).
 * Uso:  node scripts/restaurar.js                 (elige de una lista)
 *       node scripts/restaurar.js ruta\\archivo.dump --si   (sin preguntas, para usos avanzados)
 */
const { spawnSync } = require('child_process');
const readline = require('readline');
const { fs, path, registrar, datosBD, programaPg } = require('./comun');
const { respaldar, CARPETA, COPIA, PATRON } = require('./respaldo');

const log = (t) => registrar('respaldos', t);
const preguntar = (rl, p) => new Promise((ok) => rl.question(p, ok));

function listar() {
  const vistos = new Map();
  for (const carpeta of [CARPETA, COPIA].filter(Boolean)) {
    try {
      for (const f of fs.readdirSync(carpeta)) if (PATRON.test(f) && !vistos.has(f)) vistos.set(f, path.join(carpeta, f));
    } catch { /* carpeta no existe */ }
  }
  return [...vistos.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([nombre, ruta]) => ({ nombre, ruta }));
}

function restaurar(archivo) {
  const bd = datosBD();
  const env = { ...process.env, PGPASSWORD: bd.clave };
  const r = spawnSync(programaPg('pg_restore'), [
    '-h', bd.host, '-p', bd.port, '-U', bd.usuario, '-d', bd.base,
    '--clean', '--if-exists', '--no-owner', '--no-privileges', '--single-transaction', '--exit-on-error', archivo,
  ], { env, encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error((r.stderr || r.error?.message || 'error desconocido').trim());
}

(async () => {
  let archivo = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : null;
  const sinPreguntar = process.argv.includes('--si');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    if (!archivo) {
      const lista = listar().slice(0, 20);
      if (!lista.length) throw new Error(`No hay respaldos en ${CARPETA}${COPIA ? ' ni en ' + COPIA : ''}.`);
      console.log('\nRespaldos disponibles (el 1 es el más reciente):\n');
      lista.forEach((r, i) => console.log(`  ${String(i + 1).padStart(2)}.  ${r.nombre}   (${(fs.statSync(r.ruta).size / 1048576).toFixed(2)} MB)`));
      const n = Number(await preguntar(rl, '\nEscribe el número del respaldo que quieres recuperar y presiona Enter: '));
      if (!n || n < 1 || n > lista.length) throw new Error('Número no válido. No se cambió nada.');
      archivo = lista[n - 1].ruta;
    }
    if (!fs.existsSync(archivo)) throw new Error(`No existe el archivo ${archivo}`);
    if (!sinPreguntar) {
      console.log(`\nATENCIÓN: se reemplazarán TODOS los datos actuales por los de:\n  ${archivo}`);
      const ok = await preguntar(rl, 'Para continuar escribe SI (en mayúsculas) y presiona Enter: ');
      if (ok.trim() !== 'SI') throw new Error('Cancelado. No se cambió nada.');
    }
    log('Respaldo de seguridad del estado actual antes de restaurar...');
    try { respaldar('antes-de-restaurar'); } catch (e) { log(`AVISO: no se pudo respaldar el estado actual (${e.message}).`); }
    log(`Restaurando ${archivo} ...`);
    restaurar(archivo);
    log('Restauración terminada correctamente.');
    process.exitCode = 0;
  } catch (e) {
    log(`ERROR: ${e.message}`);
    process.exitCode = 1;
  } finally {
    rl.close();
  }
})();
