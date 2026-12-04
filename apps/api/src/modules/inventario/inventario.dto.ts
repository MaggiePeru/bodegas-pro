import { Type } from 'class-transformer';
import {
  ArrayMinSize, IsArray, IsDateString, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min, MinLength, ValidateNested,
} from 'class-validator';
import { PaginacionDto } from '../../common/paginacion';
import { MotivoMerma, TipoMovimientoKardex } from '../../generated/prisma/client';

export class ItemCompraDto {
  @IsUUID() productoId: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) cantidad: number;
  @IsNumber({ maxDecimalPlaces: 4 }) @Min(0) costoUnitario: number;
  @IsOptional() @IsDateString() fechaVencimiento?: string;
  @IsOptional() @IsString() codigoLote?: string;
}

export class CrearCompraDto {
  @IsUUID() proveedorId: string;
  @IsOptional() @IsString() numeroDocumento?: string;
  @IsOptional() @IsString() notas?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ItemCompraDto) items: ItemCompraDto[];
}

export class CrearMermaDto {
  @IsUUID() loteId: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) cantidad: number;
  @IsEnum(MotivoMerma) motivo: MotivoMerma;
  /** Motivo escrito: obligatorio. */
  @IsString() @IsNotEmpty() @MinLength(3) detalle: string;
}

export class FiltroKardexDto extends PaginacionDto {
  @IsUUID() productoId: string;
  @IsOptional() @IsEnum(TipoMovimientoKardex) tipo?: TipoMovimientoKardex;
}

export class FiltroMermasDto extends PaginacionDto {
  @IsOptional() @IsUUID() productoId?: string;
  @IsOptional() @IsEnum(MotivoMerma) motivo?: MotivoMerma;
}
