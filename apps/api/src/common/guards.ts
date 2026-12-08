import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Rol } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { ES_PUBLICO, ROLES } from './decorators';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const publico = this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, [ctx.getHandler(), ctx.getClass()]);
    if (publico) return true;

    const req = ctx.switchToHttp().getRequest();
    const [tipo, token] = (req.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException('Debes iniciar sesión.');

    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync(token, { secret: process.env.JWT_ACCESS_SECRET });
    } catch {
      throw new UnauthorizedException('Tu sesión venció. Vuelve a ingresar.');
    }
    // Si desactivan al usuario, pierde acceso al instante (no esperamos a que venza el token).
    const u = await this.prisma.real.usuario.findUnique({ // siempre el usuario REAL (también en práctica)
      where: { id: payload.sub },
      select: { id: true, nombre: true, username: true, rol: true, activo: true },
    });
    if (!u || !u.activo) throw new UnauthorizedException('Tu usuario está desactivado.');
    req.usuario = { id: u.id, nombre: u.nombre, username: u.username, rol: u.rol };
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<Rol[]>(ROLES, [ctx.getHandler(), ctx.getClass()]);
    if (!roles || roles.length === 0) return true;
    const usuario = ctx.switchToHttp().getRequest().usuario;
    if (!usuario || !roles.includes(usuario.rol)) {
      throw new ForbiddenException('No tienes permiso para hacer esto. Pide ayuda al administrador.');
    }
    return true;
  }
}
