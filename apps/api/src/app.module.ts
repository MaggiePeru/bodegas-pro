import './common/bigint-json';
import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { FiltroErrores } from './common/filtro-errores';
import { JwtAuthGuard, RolesGuard } from './common/guards';
import { AlertasModule } from './modules/alertas/alertas';
import { AuditoriaModule } from './modules/auditoria/auditoria';
import { AuthModule } from './modules/auth/auth.module';
import { CajaModule } from './modules/caja/caja.controller';
import { CatalogoModule } from './modules/catalogo/catalogo.module';
import { ClientesModule } from './modules/clientes/clientes.controller';
import { ConfiguracionModule } from './modules/configuracion/configuracion';
import { InventarioModule } from './modules/inventario/inventario.module';
import { PracticaModule } from './modules/practica/practica';
import { ReportesModule } from './modules/reportes/reportes';
import { SistemaModule } from './modules/sistema/sistema';
import { UsuariosModule } from './modules/usuarios/usuarios.module';
import { VentasModule } from './modules/ventas/ventas.controller';
import { PrismaModule } from './prisma/prisma.module';
import { SeedService } from './seed/seed.service';

@Module({
  imports: [
    PrismaModule, AuthModule, UsuariosModule, CatalogoModule, InventarioModule, CajaModule, VentasModule,
    ClientesModule, AlertasModule, ReportesModule, AuditoriaModule, ConfiguracionModule, SistemaModule, PracticaModule,
  ],
  providers: [
    SeedService,
    { provide: APP_FILTER, useClass: FiltroErrores },
    { provide: APP_GUARD, useClass: JwtAuthGuard }, // 1º: ¿está logueado?
    { provide: APP_GUARD, useClass: RolesGuard },    // 2º: ¿su rol puede?
  ],
})
export class AppModule {}
