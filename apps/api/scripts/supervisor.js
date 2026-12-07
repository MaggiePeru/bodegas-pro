/**
 * SUPERVISOR de Bodegas Pro (lo arranca Windows al encender la computadora).
 * - Inicia el sistema (dist/main.js) sin ventana.
 * - Si el sistema se cae, lo vuelve a iniciar solo (espera 2 s, y más si falla seguido).
 * - Guarda todo lo que pasa en registros/sistema-AAAA-MM.log.
 * Uso manual:  node scripts/supervisor.js
 */
const { spawn, spawnSync } = require('child_process');
const { fs, path, API, REGISTROS, esWindows, registrar } = require('./comun');

const MAIN = path.join(API, 'dist', 'main.js');
const PID_SERVIDOR = path.join(REGISTROS, 'servidor.pid');
const PID_SUPERVISOR = path.join(REGISTROS, 'supervisor.pid');
const log = (t) => registrar('sistema', t);

let hijo = null;
let deteniendo = false;
let espera = 2000;
let inicio = 0;

/** Si quedó un servidor huérfano de una ejecución anterior (p. ej. Windows mató al supervisor), lo cierra. */
function cerrarHuerfano() {
  let pid;
  try { pid = Number(fs.readFileSync(PID_SERVIDOR, 'utf8').trim()); } catch { return; }
  if (!pid) return;
  try { process.kill(pid, 0); } catch { return; } // ya no existe
  let esNuestro = false;
  if (esWindows) {
    const r = spawnSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
    esNuestro = /node\.exe/i.test(r.stdout || '');
  } else {
    try { esNuestro = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').includes('main.js'); } catch { esNuestro = false; }
  }
  if (!esNuestro) return;
  log(`Cerrando un servidor anterior que quedó abierto (PID ${pid}).`);
  if (esWindows) spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { windowsHide: true });
  else try { process.kill(pid, 'SIGKILL'); } catch { /* ya terminó */ }
}

function iniciar() {
  if (!fs.existsSync(MAIN)) {
    log(`ERROR: no existe ${MAIN}. Ejecuta el instalador para compilar el sistema.`);
    return setTimeout(iniciar, 30000);
  }
  inicio = Date.now();
  hijo = spawn(process.execPath, [MAIN], { cwd: API, env: { ...process.env, NO_COLOR: '1', FORCE_COLOR: '0' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  fs.writeFileSync(PID_SERVIDOR, String(hijo.pid));
  log(`Sistema iniciado (PID ${hijo.pid}).`);
  const volcar = (datos) => String(datos).split(/\r?\n/).filter((l) => l.trim()).forEach((l) => log(`  ${l}`));
  hijo.stdout.on('data', volcar);
  hijo.stderr.on('data', volcar);
  hijo.on('exit', (codigo, senal) => {
    hijo = null;
    try { fs.unlinkSync(PID_SERVIDOR); } catch { /* ya no está */ }
    if (deteniendo) return;
    const duro = Date.now() - inicio;
    espera = duro > 60000 ? 2000 : Math.min(espera * 2, 30000);
    log(`El sistema se detuvo (código ${codigo ?? '-'}${senal ? `, señal ${senal}` : ''}). Se reinicia en ${espera / 1000} s.`);
    setTimeout(iniciar, espera);
  });
}

function detener(motivo) {
  if (deteniendo) return;
  deteniendo = true;
  log(`Deteniendo (${motivo}).`);
  const salir = () => { try { fs.unlinkSync(PID_SUPERVISOR); } catch { /* */ } process.exit(0); };
  if (!hijo) return salir();
  hijo.once('exit', salir);
  if (esWindows) spawnSync('taskkill', ['/PID', String(hijo.pid), '/T', '/F'], { windowsHide: true });
  else hijo.kill('SIGTERM');
  setTimeout(salir, 5000);
}

['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP'].forEach((s) => process.on(s, () => detener(s)));
fs.writeFileSync(PID_SUPERVISOR, String(process.pid));
log('==== Supervisor de Bodegas Pro en marcha ====');
cerrarHuerfano();
iniciar();
