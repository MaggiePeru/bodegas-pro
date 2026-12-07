import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { IsBoolean, IsEnum, IsNotEmpty, IsOptional, IsString, Matches, MinLength } from 'class-validator';
import * as bcrypt from 'bcryptjs';
import { auditar } from '../../common/auditoria';
import { Rol } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export class CrearUsuarioDto {
  @IsString() @IsNotEmpty() nombre: string;
  @IsString() @Matches(/^[a-zA-Z0-9._-]{3,30}$/) username: string;
  @IsString() @MinLength(8) password: string;
  @IsEnum(Rol) rol: Rol;
}
export class ActualizarUsuarioDto {
  @IsOptional() @IsString() @IsNotEmpty() nombre?: string;
  @IsOptional() @IsEnum(Rol) rol?: Rol;
  @IsOptional() @IsBoolean() activo?: boolean;
  @IsOptional() @IsString() @MinLength(8) password?: string;
}

const SIN_SECRETOS = { id: true, nombre: true, username: true, rol: true, activo: true, ultimoLogin: true, creadoEn: true } as const;

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  listar() {
    return this.prisma.usuario.findMany({ select: SIN_SECRETOS, orderBy: { nombre: 'asc' } });
  }

  async crear(dto: CrearUsuarioDto, adminId: string) {
    const username = dto.username.toLowerCase();
    if (await this.prisma.usuario.findUnique({ where: { username } })) {
      throw new ConflictException('Ese nombre de usuario ya existe. Elige otro.');
    }
    const passwordHash = await bcrypt.hash(dto.password, Number(process.env.BCRYPT_ROUNDS ?? 10));
    return this.prisma.tx(async (tx) => {
      const u = await tx.usuario.create({
        data: { nombre: dto.nombre.trim(), username, passwordHash, rol: dto.rol },
        select: SIN_SECRETOS,
      });
      await auditar(tx, { usuarioId: adminId, accion: 'USUARIO_CREADO', entidad: 'Usuario', entidadId: u.id, detalle: { username, rol: dto.rol } });
      return u;
    });
  }

  async actualizar(id: string, dto: ActualizarUsuarioDto, adminId: string) {
    const actual = await this.prisma.usuario.findUnique({ where: { id } });
    if (!actual) throw new NotFoundException('Usuario no encontrado.');
    const dejaDeSerAdmin = actual.rol === 'ADMIN' && ((dto.rol && dto.rol !== 'ADMIN') || dto.activo === false);
    if (dejaDeSerAdmin) {
      const otros = await this.prisma.usuario.count({ where: { rol: 'ADMIN', activo: true, id: { not: id } } });
      if (otros === 0) throw new ConflictException('Debe quedar al menos un administrador activo.');
    }
    const data: Record<string, unknown> = {};
    if (dto.nombre !== undefined) data.nombre = dto.nombre.trim();
    if (dto.rol !== undefined) data.rol = dto.rol;
    if (dto.activo !== undefined) data.activo = dto.activo;
    if (dto.password) {
      data.passwordHash = await bcrypt.hash(dto.password, Number(process.env.BCRYPT_ROUNDS ?? 10));
    }
    return this.prisma.tx(async (tx) => {
      const u = await tx.usuario.update({ where: { id }, data, select: SIN_SECRETOS });
      // Nueva clave o usuario desactivado: se cierran sus sesiones en TODOS los dispositivos
      if (dto.password || dto.activo === false) await tx.sesionUsuario.deleteMany({ where: { usuarioId: id } });
      await auditar(tx, {
        usuarioId: adminId,
        accion: 'USUARIO_MODIFICADO',
        entidad: 'Usuario',
        entidadId: id,
        detalle: { campos: Object.keys(dto).filter((k) => k !== 'password'), cambioClave: !!dto.password },
      });
      return u;
    });
  }
}
