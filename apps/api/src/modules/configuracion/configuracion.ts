import { Body, Controller, Get, Module, Patch } from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString } from 'class-validator';
import { auditar } from '../../common/auditoria';
import { Publico, Roles, UsuarioActual } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';

export class ActualizarConfigDto {
  @IsOptional() @IsString() nombreNegocio?: string;
  @IsOptional() @IsString() ruc?: string;
  @IsOptional() @IsString() direccion?: string;
  @IsOptional() @IsString() telefono?: string;
  @IsOptional() @IsString() mensajePieTicket?: string;
  @IsOptional() @IsInt() @IsIn([7, 15, 30]) diasAlertaVencimiento?: number;
}

@Controller('configuracion')
export class ConfiguracionController {
  constructor(private readonly prisma: PrismaService) {}

  /** Sin iniciar sesión: solo el nombre de la bodega, para mostrarlo en la pantalla de ingreso. */
  @Publico() @Get('publica')
  async publica() {
    const c = await this.prisma.configuracion.findUnique({ where: { id: 1 }, select: { nombreNegocio: true } });
    return { nombreNegocio: c?.nombreNegocio ?? 'Mi Bodega' };
  }

  @Get()
  obtener() {
    return this.prisma.configuracion.findUniqueOrThrow({ where: { id: 1 } });
  }

  @Roles('ADMIN') @Patch()
  actualizar(@Body() dto: ActualizarConfigDto, @UsuarioActual() u: UsuarioActual) {
    return this.prisma.tx(async (tx) => {
      const c = await tx.configuracion.update({ where: { id: 1 }, data: dto });
      await auditar(tx, { usuarioId: u.id, accion: 'CONFIG_CAMBIADA', entidad: 'Configuracion', entidadId: '1', detalle: { ...dto } });
      return c;
    });
  }
}

@Module({ controllers: [ConfiguracionController] })
export class ConfiguracionModule {}
