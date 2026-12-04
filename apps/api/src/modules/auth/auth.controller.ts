import { Body, Controller, Get, HttpCode, Post } from '@nestjs/common';
import { Publico, UsuarioActual } from '../../common/decorators';
import { AuthService } from './auth.service';
import { LoginDto, RefreshDto } from './auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico() @Post('login') @HttpCode(200)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto.username, dto.password);
  }

  @Publico() @Post('refresh') @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refrescar(dto.refreshToken);
  }

  @Post('logout') @HttpCode(200)
  logout(@UsuarioActual() u: UsuarioActual) {
    return this.auth.logout(u.id);
  }

  @Get('yo')
  yo(@UsuarioActual() u: UsuarioActual) {
    return u;
  }
}
