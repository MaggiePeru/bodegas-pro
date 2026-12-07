import { ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomUUID } from 'crypto';
import { Usuario } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

// SHA-256 (no bcrypt): bcrypt solo mira los primeros 72 bytes y un JWT empieza igual para todos.
const huella = (t: string) => createHash('sha256').update(t).digest('hex');
/** Máximo de dispositivos con sesión abierta por usuario; al pasarlo se cierra la más antigua. */
const MAX_SESIONES = 10;

const duracionMs = (texto: string) => {
  const m = /^(\d+)\s*([smhd])$/.exec(texto.trim());
  if (!m) return 7 * 86400000;
  return Number(m[1]) * { s: 1000, m: 60000, h: 3600000, d: 86400000 }[m[2] as 's' | 'm' | 'h' | 'd'];
};

@Injectable()
export class AuthService {
  /** Freno simple contra adivinar contraseñas: 5 fallos => 5 minutos de espera. */
  private fallos = new Map<string, { n: number; hasta: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login(username: string, password: string, dispositivo?: string) {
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
    const jti = randomUUID();
    const tokens = await this.emitir(u, jti);
    await this.prisma.$transaction(async (tx) => {
      await tx.sesionUsuario.create({
        data: { id: jti, usuarioId: u.id, tokenHash: huella(tokens.refreshToken), dispositivo: dispositivo?.slice(0, 200), expiraEn: this.vence() },
      });
      // Limpieza: sesiones vencidas y exceso de dispositivos
      await tx.sesionUsuario.deleteMany({ where: { usuarioId: u.id, expiraEn: { lt: new Date() } } });
      const viejas = await tx.sesionUsuario.findMany({ where: { usuarioId: u.id }, orderBy: { ultimoUso: 'desc' }, skip: MAX_SESIONES, select: { id: true } });
      if (viejas.length) await tx.sesionUsuario.deleteMany({ where: { id: { in: viejas.map((v) => v.id) } } });
      await tx.usuario.update({ where: { id: u.id }, data: { ultimoLogin: new Date() } });
    });
    return { ...tokens, usuario: { id: u.id, nombre: u.nombre, username: u.username, rol: u.rol } };
  }

  /** Rotación por dispositivo: cada refresh entrega un par nuevo y el anterior de ESE dispositivo deja de servir. */
  async refrescar(refreshToken: string) {
    let payload: { sub: string; jti?: string };
    try {
      payload = await this.jwt.verifyAsync(refreshToken, { secret: process.env.JWT_REFRESH_SECRET });
    } catch {
      throw new UnauthorizedException('Tu sesión venció. Vuelve a ingresar.');
    }
    const sesion = payload.jti ? await this.prisma.sesionUsuario.findUnique({ where: { id: payload.jti }, include: { usuario: true } }) : null;
    if (!sesion || sesion.usuarioId !== payload.sub || sesion.tokenHash !== huella(refreshToken) || sesion.expiraEn < new Date() || !sesion.usuario.activo) {
      // Un refresh token ya usado puede indicar robo: se cierra esa sesión por seguridad.
      if (sesion && sesion.tokenHash !== huella(refreshToken)) await this.prisma.sesionUsuario.delete({ where: { id: sesion.id } }).catch(() => {});
      throw new UnauthorizedException('Tu sesión ya no es válida. Vuelve a ingresar.');
    }
    const tokens = await this.emitir(sesion.usuario, sesion.id);
    await this.prisma.sesionUsuario.update({
      where: { id: sesion.id },
      data: { tokenHash: huella(tokens.refreshToken), ultimoUso: new Date(), expiraEn: this.vence() },
    });
    return tokens;
  }

  /** Cierra la sesión de ESTE dispositivo (las demás siguen abiertas). */
  async logout(usuarioId: string, refreshToken?: string) {
    if (refreshToken) {
      const payload = this.jwt.decode(refreshToken) as { jti?: string; sub?: string } | null;
      if (payload?.jti && payload.sub === usuarioId) await this.prisma.sesionUsuario.deleteMany({ where: { id: payload.jti, usuarioId } });
    }
    return { mensaje: 'Sesión cerrada.' };
  }

  private vence() {
    return new Date(Date.now() + duracionMs(process.env.JWT_REFRESH_TTL ?? '7d'));
  }

  private async emitir(u: Usuario, jti: string) {
    const accessToken = await this.jwt.signAsync(
      { sub: u.id, rol: u.rol, username: u.username },
      { secret: process.env.JWT_ACCESS_SECRET, expiresIn: (process.env.JWT_ACCESS_TTL ?? '15m') as any },
    );
    const refreshToken = await this.jwt.signAsync(
      { sub: u.id, jti, n: randomUUID() },
      { secret: process.env.JWT_REFRESH_SECRET, expiresIn: (process.env.JWT_REFRESH_TTL ?? '7d') as any },
    );
    return { accessToken, refreshToken };
  }
}
