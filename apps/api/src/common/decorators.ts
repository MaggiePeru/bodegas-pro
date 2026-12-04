import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { Rol } from '../generated/prisma/client';

export const ES_PUBLICO = 'esPublico';
export const ROLES = 'roles';
/** Ruta sin login (solo /auth/login y /auth/refresh). */
export const Publico = () => SetMetadata(ES_PUBLICO, true);
/** Restringe la ruta a estos roles. Sin decorador = cualquier usuario autenticado. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

export interface UsuarioActual {
  id: string;
  nombre: string;
  username: string;
  rol: Rol;
}

export const UsuarioActual = createParamDecorator((_: unknown, ctx: ExecutionContext): UsuarioActual => {
  return ctx.switchToHttp().getRequest().usuario;
});

export const IpCliente = createParamDecorator((_: unknown, ctx: ExecutionContext): string | undefined => {
  const req = ctx.switchToHttp().getRequest();
  return req.ip;
});
