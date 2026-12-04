import { Body, Controller, Get, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { UsuarioActual } from '../../common/decorators';
import { AbonoDto, ActualizarClienteDto, BuscarClientesDto, ClientesService, CrearClienteDto } from './clientes.service';

@Controller('clientes')
export class ClientesController {
  constructor(private readonly svc: ClientesService) {}

  @Get() listar(@Query() f: BuscarClientesDto) { return this.svc.listar(f); }
  @Post() crear(@Body() dto: CrearClienteDto, @UsuarioActual() u: UsuarioActual) { return this.svc.crear(dto, u); }
  @Patch(':id') actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ActualizarClienteDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.actualizar(id, dto, u);
  }
  @Get(':id/estado-cuenta') estado(@Param('id', ParseUUIDPipe) id: string) { return this.svc.estadoCuenta(id); }
  @Post(':id/abonos') abonar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AbonoDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.abonar(id, dto, u);
  }
}

@Module({ controllers: [ClientesController], providers: [ClientesService] })
export class ClientesModule {}
