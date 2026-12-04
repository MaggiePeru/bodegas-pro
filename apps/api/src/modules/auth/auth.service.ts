import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomUUID } from 'crypto';
import { Usuario } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

// SHA-256 (no bcrypt): bcrypt solo mira los primeros 72 bytes y un JWT empieza igual para todos.
const huella = (t: string) => createHash('sha256').update(t).digest('hex');

@Injectable()
export class AuthService {
  /** Freno simple contra adivinar contraseñas: 5 fallos => 5 minutos de espera. */
  private fallos = new Map<string, { n: number; hasta: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(username: string, password: string) {
    const clave = username.toLowerCase();
    const f = this.fallos.get(clave);
    if (f && f.n >= 5 && f.hasta > Date.now()) {
      throw new ForbiddenException('Demasiados intentos. Espera 5 minutos e intenta de nuevo.');
    }
    const u = await this.prisma.usuario.findUnique({ where: { username: clave } });
    const ok = !!u && u.activo && (await bcrypt.compare(password, u.passwordHash));
    if (!ok || !u) {
      this.fallos.set(clave, { n: (f && f.hasta > Date.now() ? f.n : 0) + 1, hasta: Date.now() + 5 * 60 * 1000 });
      throw new UnauthorizedException('Usuario o contraseña incorrectos.');
    }
    this.fallos.delete(clave);
    const tokens = await this.emitir(u);
    await this.prisma.usuario.update({
      where: { id: u.id },
      data: { ultimoLogin: new Date(), refreshTokenHash: huella(tokens.refreshToken) },
    });
    return { ...tokens, usuario: { id: u.id, nombre: u.nombre, username: u.username, rol: u.rol } };
  }

  /** Rotación: cada refresh entrega un par nuevo y el anterior deja de servir. */
  async refrescar(refreshToken: string) {
    let payload: { sub: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, { secret: process.env.JWT_REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException('Tu sesión venció. Vuelve a ingresar.');
    }
    const u = await this.prisma.usuario.findUnique({ where: { id: payload.sub } });
    if (!u || !u.activo || u.refreshTokenHash !== huella(refreshToken)) {
      throw new UnauthorizedException('Tu sesión ya no es válida. Vuelve a ingresar.');
    }
    const tokens = await this.emitir(u);
    await this.prisma.usuario.update({ where: { id: u.id }, data: { refreshTokenHash: huella(tokens.refreshToken) } });
    return tokens;
  }

  async logout(usuarioId: string) {
    await this.prisma.usuario.update({ where: { id: usuarioId }, data: { refreshTokenHash: null } });
    return { mensaje: 'Sesión cerrada.' };
  }

  private async emitir(u: Usuario) {
    const accessToken = await this.jwt.signAsync(
      { sub: u.id, rol: u.rol, username: u.username },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: (process.env.JWT_ACCESS_TTL ?? '15m') as any },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: u.id, jti: randomUUID() },
      { secret: process.env.JWT_REFRESH_SECRET, expiresIn: (process.env.JWT_REFRESH_TTL ?? '7d') as any },
    );
    return { accessToken, refreshToken };
  }
}
