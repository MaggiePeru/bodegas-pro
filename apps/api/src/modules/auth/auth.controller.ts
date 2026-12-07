import { Body, Controller, Get, Headers, HttpCode, Post } from '@nestjs/common';
import { Publico, UsuarioActual } from '../../common/decorators';
import { AuthService } from './auth.service';
import { LoginDto, LogoutDto, RefreshDto } from './auth.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Publico() @Post('login') @HttpCode(200)
  login(@Body() dto: LoginDto, @Headers('user-agent') agente?: string) {
    return this.auth.login(dto.username, dto.password, agente);
  }

  @Publico() @Post('refresh') @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refrescar(dto.refreshToken);
  }

  @Post('logout') @HttpCode(200)
  logout(@UsuarioActual() u: UsuarioActual, @Body() dto: LogoutDto) {
    return this.auth.logout(u.id, dto.refreshToken);
  }

  @Get('yo')
  yo(@UsuarioActual() u: UsuarioActual) {
    return u;
  }
}
