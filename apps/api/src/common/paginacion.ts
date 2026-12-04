import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class PaginacionDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) pagina?: number = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limite?: number = 20;
}

export const paginar = (p: PaginacionDto) => {
  const limite = p.limite ?? 20;
  const pagina = p.pagina ?? 1;
  return { take: limite, skip: (pagina - 1) * limite, pagina, limite };
};
