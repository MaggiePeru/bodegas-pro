import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

const TRADUCCIONES: Record<string, string> = {
  isNotEmpty: 'es obligatorio',
  isDefined: 'es obligatorio',
  isString: 'debe ser texto',
  isInt: 'debe ser un número entero',
  isNumber: 'debe ser un número válido (revisa los decimales permitidos)',
  isBoolean: 'debe ser verdadero o falso',
  isEnum: 'tiene un valor no permitido',
  isUUID: 'no es un identificador válido',
  isArray: 'debe ser una lista',
  arrayMinSize: 'no puede estar vacío',
  min: 'es menor al mínimo permitido',
  max: 'supera el máximo permitido',
  minLength: 'es muy corto',
  maxLength: 'es muy largo',
  isDateString: 'debe ser una fecha con formato AAAA-MM-DD',
  matches: 'tiene un formato inválido',
  whitelistValidation: 'no es un campo permitido',
};

function aplanar(errores: ValidationError[], prefijo = ''): string[] {
  return errores.flatMap((e) => {
    const campo = prefijo ? `${prefijo}.${e.property}` : e.property;
    const propios = Object.keys(e.constraints ?? {}).map(
      (k) => `El campo '${campo}' ${TRADUCCIONES[k] ?? 'es inválido'}.`,
    );
    return [...propios, ...aplanar(e.children ?? [], campo)];
  });
}

export const crearValidationPipe = () =>
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errores) => new BadRequestException(aplanar(errores)),
  });
