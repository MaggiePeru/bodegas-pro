import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { Roles, UsuarioActual } from '../../common/decorators';
import { ActualizarUsuarioDto, CrearUsuarioDto, UsuariosService } from './usuarios.service';

@Roles('ADMIN')
@Controller('usuarios')
export class UsuariosController {
  constructor(private readonly svc: UsuariosService) {}

  @Get() listar() { return this.svc.listar(); }
  @Post() crear(@Body() dto: CrearUsuarioDto, @UsuarioActual() u: UsuarioActual) { return this.svc.crear(dto, u.id); }
  @Patch(':id')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ActualizarUsuarioDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.actualizar(id, dto, u.id);
  }
}
