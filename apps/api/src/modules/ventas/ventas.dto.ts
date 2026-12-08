import { Type } from 'class-transformer';
import {
  ArrayMinSize, IsArray, IsBoolean, IsDateString, IsEnum, IsNotEmpty, IsNumber, IsOptional, IsString, IsUUID, Min, MinLength, ValidateNested,
} from 'class-validator';
import { PaginacionDto } from '../../common/paginacion';
import { EstadoVenta, MetodoPago, TipoComprobante, TipoDocumento } from '../../generated/prisma/client';

export class ItemVentaDto {
  @IsUUID() productoId: string;
  /** Decimales (hasta gramos) para productos al peso; enteros para los demás. */
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) cantidad: number;
}

export class PagoDto {
  @IsEnum(MetodoPago) metodo: MetodoPago;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) monto: number;
  @IsOptional() @IsString() referencia?: string;
}

export class CrearVentaDto {
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ItemVentaDto) items: ItemVentaDto[];
  /** Puede ir vacío solo si es fiado sin pago inicial. */
  @IsArray() @ValidateNested({ each: true }) @Type(() => PagoDto) pagos: PagoDto[];
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) efectivoRecibido?: number;
  @IsOptional() @IsBoolean() esFiado?: boolean;
  @IsOptional() @IsUUID() clienteId?: string;
  @IsOptional() @IsEnum(TipoComprobante) tipoComprobante?: TipoComprobante;
  @IsOptional() @IsEnum(TipoDocumento) clienteTipoDoc?: TipoDocumento;
  @IsOptional() @IsString() clienteNumeroDoc?: string;
  @IsOptional() @IsString() clienteNombre?: string;
}

export class AnularVentaDto {
  @IsString() @IsNotEmpty() @MinLength(3) motivo: string;
  /** Si anula un VENDEDOR: usuario y contraseña del dueño (o de otro administrador) que lo autoriza en ese momento. */
  @IsOptional() @IsString() autorizaUsuario?: string;
  @IsOptional() @IsString() autorizaClave?: string;
}

export class FiltroVentasDto extends PaginacionDto {
  @IsOptional() @IsEnum(EstadoVenta) estado?: EstadoVenta;
  @IsOptional() @IsDateString() desde?: string;
  @IsOptional() @IsDateString() hasta?: string;
  @IsOptional() @IsUUID() clienteId?: string;
}
