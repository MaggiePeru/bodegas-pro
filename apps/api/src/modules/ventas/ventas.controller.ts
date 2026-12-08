import { Body, Controller, Get, Header, Module, Param, ParseUUIDPipe, Post, Query, Res, StreamableFile } from '@nestjs/common';
import { UsuarioActual } from '../../common/decorators';
import { ComprobanteService } from './comprobante.service';
import { AnularVentaDto, CrearVentaDto, FiltroVentasDto } from './ventas.dto';
import { VentasService } from './ventas.service';

@Controller('ventas')
export class VentasController {
  constructor(private readonly svc: VentasService, private readonly comprobante: ComprobanteService) {}

  /** COBRAR / FIAR */
  @Post() crear(@Body() dto: CrearVentaDto, @UsuarioActual() u: UsuarioActual) { return this.svc.crear(dto, u); }
  @Get() listar(@Query() f: FiltroVentasDto, @UsuarioActual() u: UsuarioActual) { return this.svc.listar(f, u); }
  @Get(':id') obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioActual) { return this.svc.obtener(id, u); }

  @Get(':id/comprobante')
  @Header('Content-Type', 'application/pdf')
  async pdf(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioActual) {
    return new StreamableFile(await this.comprobante.generarPdf(id, u));
  }

  /** El dueño anula directo; un vendedor necesita la contraseña del dueño en ese momento. */
  @Post(':id/anular')
  anular(@Param('id', ParseUUIDPipe) id: string, @Body() dto: AnularVentaDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.anular(id, dto, u);
  }
}

@Module({ controllers: [VentasController], providers: [VentasService, ComprobanteService] })
export class VentasModule {}
