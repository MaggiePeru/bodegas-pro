import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { Roles, UsuarioActual } from '../../common/decorators';
import { PaginacionDto } from '../../common/paginacion';
import { CrearCompraDto, CrearMermaDto, FiltroKardexDto, FiltroMermasDto } from './inventario.dto';
import { InventarioService } from './inventario.service';

@Roles('ADMIN')
@Controller()
export class InventarioController {
  constructor(private readonly svc: InventarioService) {}

  @Post('compras') compra(@Body() dto: CrearCompraDto, @UsuarioActual() u: UsuarioActual) { return this.svc.registrarCompra(dto, u.id); }
  @Get('compras') compras(@Query() p: PaginacionDto) { return this.svc.listarCompras(p); }
  @Get('productos/:id/lotes') lotes(@Param('id', ParseUUIDPipe) id: string) { return this.svc.lotesDeProducto(id); }
  @Get('kardex') kardex(@Query() f: FiltroKardexDto) { return this.svc.kardex(f); }
  @Post('mermas') merma(@Body() dto: CrearMermaDto, @UsuarioActual() u: UsuarioActual) { return this.svc.registrarMerma(dto, u.id); }
  @Get('mermas') mermas(@Query() f: FiltroMermasDto) { return this.svc.listarMermas(f); }
}
