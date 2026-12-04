import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Roles, UsuarioActual } from '../../common/decorators';
import { ActualizarProductoDto, BuscarProductosDto, CrearCategoriaDto, CrearProductoDto, CrearProveedorDto } from './catalogo.dto';
import { CatalogoService } from './catalogo.service';

@Controller()
export class CatalogoController {
  constructor(private readonly svc: CatalogoService) {}

  // Búsqueda instantánea (nombre o código) con paginación — ADMIN y VENDEDOR
  @Get('productos') buscar(@Query() f: BuscarProductosDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.buscar(f, u.rol === 'ADMIN');
  }
  @Get('productos/por-codigo/:codigo') porCodigo(@Param('codigo') c: string, @UsuarioActual() u: UsuarioActual) {
    return this.svc.porCodigo(c, u.rol === 'ADMIN');
  }
  @Get('productos/:id') obtener(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioActual) {
    return this.svc.obtener(id, u.rol === 'ADMIN');
  }

  @Roles('ADMIN') @Post('productos') crear(@Body() dto: CrearProductoDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.crear(dto, u.id);
  }
  @Roles('ADMIN') @Patch('productos/:id')
  actualizar(@Param('id', ParseUUIDPipe) id: string, @Body() dto: ActualizarProductoDto, @UsuarioActual() u: UsuarioActual) {
    return this.svc.actualizar(id, dto, u.id);
  }
  /** Borrado lógico: nunca se elimina físicamente. */
  @Roles('ADMIN') @Delete('productos/:id') desactivar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioActual) {
    return this.svc.desactivar(id, u.id);
  }
  @Roles('ADMIN') @Post('productos/:id/reactivar') reactivar(@Param('id', ParseUUIDPipe) id: string, @UsuarioActual() u: UsuarioActual) {
    return this.svc.reactivar(id, u.id);
  }
  @Roles('ADMIN') @Get('productos/:id/historial-precios') historial(@Param('id', ParseUUIDPipe) id: string) {
    return this.svc.historialPrecios(id);
  }

  @Get('categorias') categorias() { return this.svc.categorias(); }
  @Roles('ADMIN') @Post('categorias') crearCategoria(@Body() dto: CrearCategoriaDto) { return this.svc.crearCategoria(dto); }
  @Roles('ADMIN') @Get('proveedores') proveedores() { return this.svc.proveedores(); }
  @Roles('ADMIN') @Post('proveedores') crearProveedor(@Body() dto: CrearProveedorDto) { return this.svc.crearProveedor(dto); }
}
