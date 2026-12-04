import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { PaginacionDto } from '../../common/paginacion';
import { UnidadMedida } from '../../generated/prisma/client';

export class CrearProductoDto {
  @IsOptional() @IsString() @IsNotEmpty() codigo?: string;
  @IsString() @IsNotEmpty() nombre: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  /** Alternativa rápida: escribir el nombre de la categoría (si no existe, se crea). */
  @IsOptional() @IsString() @IsNotEmpty() categoriaNombre?: string;
  @IsOptional() @IsUUID() proveedorId?: string;
  @IsOptional() @IsEnum(UnidadMedida) unidad?: UnidadMedida;
  @IsOptional() @IsBoolean() esPorPeso?: boolean;
  @IsOptional() @IsBoolean() afectoIgv?: boolean;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) precioCompra: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) precioVenta: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) stockMinimo?: number;
  /** Si se indica, crea un lote inicial con el precioCompra como costo. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) stockInicial?: number;
  @IsOptional() @IsDateString() fechaVencimiento?: string;
}

export class ActualizarProductoDto {
  /** Para asignar el código de barras real (escaneado) a un producto existente. */
  @IsOptional() @IsString() @IsNotEmpty() codigo?: string;
  @IsOptional() @IsString() @IsNotEmpty() nombre?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  @IsOptional() @IsUUID() proveedorId?: string;
  @IsOptional() @IsEnum(UnidadMedida) unidad?: UnidadMedida;
  @IsOptional() @IsBoolean() esPorPeso?: boolean;
  @IsOptional() @IsBoolean() afectoIgv?: boolean;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) precioCompra?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) precioVenta?: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) stockMinimo?: number;
}

const aBool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value);

export class BuscarProductosDto extends PaginacionDto {
  @IsOptional() @IsString() q?: string;
  @IsOptional() @IsUUID() categoriaId?: string;
  /** Por defecto solo activos. */
  @IsOptional() @Transform(aBool) @IsBoolean() incluirInactivos?: boolean;
  @IsOptional() @Transform(aBool) @IsBoolean() soloStockBajo?: boolean;
}

export class CrearCategoriaDto { @IsString() @IsNotEmpty() nombre: string; }

export class CrearProveedorDto {
  @IsString() @IsNotEmpty() nombre: string;
  @IsOptional() @IsString() ruc?: string;
  @IsOptional() @IsString() telefono?: string;
  @IsOptional() @IsString() direccion?: string;
}
