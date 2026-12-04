/**
 * Prepara la base de datos: crea/actualiza las tablas (prisma db push) y aplica las reglas de seguridad.
 * Se puede ejecutar todas las veces que quieras.   npm run db:preparar        (base principal)
 *                                                  npm run db:preparar -- --test   (base de pruebas)
 */
import 'dotenv/config';
import { spawnSync } from 'child_process';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';

const esTest = process.argv.includes('--test');
const url = esTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL;
if (!url) {
  console.error(`Falta ${esTest ? 'TEST_DATABASE_URL' : 'DATABASE_URL'} en el archivo .env`);
  process.exit(1);
}

(async () => {
  console.log(`> Preparando la base de datos ${esTest ? 'de PRUEBAS' : 'principal'}...`);
  const r = spawnSync('npx', ['prisma', 'db', 'push'], {
    stdio: 'inherit', shell: true, cwd: join(__dirname, '..'), env: { ...process.env, DATABASE_URL: url },
  });
  if (r.status !== 0) {
    console.error('No se pudieron crear las tablas. ¿Está encendida la base de datos (docker compose up -d)?');
    process.exit(1);
  }
  const c = new Client({ connectionString: url });
  await c.connect();
  await c.query(readFileSync(join(__dirname, '..', 'prisma', 'reglas_extra.sql'), 'utf8'));
  await c.end();
  console.log('> Tablas y reglas de seguridad listas.');
})().catch((e) => {
  console.error('Error al aplicar las reglas de seguridad:', e.message);
  process.exit(1);
});
