import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class LoginDto {
  @IsString() @IsNotEmpty() username: string;
  @IsString() @IsNotEmpty() password: string;
}
export class RefreshDto {
  @IsString() @IsNotEmpty() refreshToken: string;
}
export class LogoutDto {
  @IsOptional() @IsString() refreshToken?: string;
}
