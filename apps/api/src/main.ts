import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { existsSync } from 'fs';
import { join } from 'path';
import { AppModule } from './app.module';
import { middlewareModo } from './common/modo';
import { crearValidationPipe } from './common/validacion';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.enableCors({ origin: process.env.CORS_ORIGIN?.split(',') ?? true });
  app.use(middlewareModo); // modo práctica: X-Modo: practica => datos de práctica
  app.useGlobalPipes(crearValidationPipe());
  app.setGlobalPrefix('api');

  // Si la interfaz ya está compilada (apps/web/dist), se sirve desde aquí mismo.
  const web = process.env.WEB_DIST ?? join(__dirname, '..', '..', 'web', 'dist');
  const hayWeb = existsSync(join(web, 'index.html'));
  if (hayWeb) {
    app.useStaticAssets(web, { index: false });
    app.use((req: any, res: any, next: any) =>
      req.method === 'GET' && !req.path.startsWith('/api') ? res.sendFile(join(web, 'index.html')) : next(),
    );
  }

  const puerto = Number(process.env.PORT ?? 3000);
  await app.listen(puerto, '0.0.0.0');
  console.log('');
  console.log('  ================================================');
  console.log(`   Bodegas Pro listo  ->  http://localhost:${puerto}`);
  if (!hayWeb) console.log('   (interfaz no compilada: solo API en /api)');
  console.log('  ================================================');
}
bootstrap();
