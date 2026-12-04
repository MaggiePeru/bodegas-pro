import 'dotenv/config';

// SEGURIDAD: los tests vacían todas las tablas. Solo corren contra una base cuyo nombre contenga "test".
const url = process.env.TEST_DATABASE_URL;
if (!url || !/test/i.test(new URL(url).pathname)) {
  throw new Error('Define TEST_DATABASE_URL apuntando a una base SOLO para pruebas (su nombre debe incluir "test").');
}
process.env.DATABASE_URL = url;
process.env.AUTO_SEED = 'false';
process.env.BCRYPT_ROUNDS = '4';
process.env.JWT_ACCESS_SECRET ??= 'test-access';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh';
process.env.DB_POOL_MAX = '30';
