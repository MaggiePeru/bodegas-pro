import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Roles, UsuarioActual } from '../../common/decorators';
import { PaginacionDto } from '../../common/paginacion';
import { AbrirCajaDto, CajaService, CerrarCajaDto } from './caja.service';

@Controller('caja')
export class CajaController {
  constructor(private readonly svc: CajaService) {}

  @Post('abrir') abrir(@Body() dto: AbrirCajaDto, @UsuarioActual() u: UsuarioActual) { return this.svc.abrir(dto, u); }
  @Get('actual') actual(@UsuarioActual() u: UsuarioActual) { return this.svc.actual(u); }
  @Post('cerrar') cerrar(@Body() dto: CerrarCajaDto, @UsuarioActual() u: UsuarioActual) { return this.svc.cerrar(dto, u); }
  @Get('historial') historial(@Query() f: PaginacionDto, @UsuarioActual() u: UsuarioActual) { return this.svc.historial(f, u); }
  @Get(':id') obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioActual) { return this.svc.obtener(id, u); }
  @Roles('ADMIN') @Post(':id/cerrar')
  cerrarCualquiera(@Param('id', ParseUUIDPipe) id: string, @Body() dto: CerrarCajaDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.cerrar(dto, u, id);
  }
}

@Module({ controllers: [CajaController], providers: [CajaService], exports: [CajaService] })
export class CajaModule {}
