import { Controller, Get, Module, Query } from '@nestjs/common';
import { IsDateString, IsEnum, IsOptional, IsUUID } from 'class-validator';
import { PaginacionDto, paginar } from '../../common/paginacion';
import { Roles } from '../../common/decorators';
import { finDiaLimaExclusivo, inicioDiaLima } from '../../common/fechas';
import { AccionAuditoria } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export class FiltroAuditoriaDto extends PaginacionDto {
  @IsOptional() @IsEnum(AccionAuditoria) accion?: AccionAuditoria;
  @IsOptional() @IsUUID() usuarioId?: string;
  @IsOptional() @IsDateString() desde?: string;
  @IsOptional() @IsDateString() hasta?: string;
}

@Roles('ADMIN')
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async listar(@Query() f: FiltroAuditoriaDto) {
    const where = {
      accion: f.accion,
      usuarioId: f.usuarioId,
      creadoEn: {
        gte: f.desde ? inicioDiaLima(f.desde.slice(0, 10)) : undefined,
        lt: f.hasta ? finDiaLimaExclusivo(f.hasta.slice(0, 10)) : undefined,
      },
    };
    const { take, skip, pagina, limite } = paginar(f);
    const [total, datos] = await Promise.all([
      this.prisma.auditoria.count({ where }),
      this.prisma.auditoria.findMany({
        where, take, skip, orderBy: { id: 'desc' },
        include: { usuario: { select: { nombre: true, username: true } } },
      }),
    ]);
    return { datos, total, pagina, limite };
  }
}

@Module({ controllers: [AuditoriaController] })
export class AuditoriaModule {}
