import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';

const TITULOS: Record<number, string> = {
  400: 'Solicitud inválida',
  401: 'No autenticado',
  403: 'Sin permiso',
  404: 'No encontrado',
  409: 'Conflicto',
  500: 'Error interno',
};

/** Todas las respuestas de error tienen la misma forma y están en español claro. */
@Catch()
export class FiltroErrores implements ExceptionFilter {
  private readonly log = new Logger('Errores');

  catch(exception: unknown, host: ArgumentsHost) {
    const http = host.switchToHttp();
    const res = http.getResponse();
    const req = http.getRequest();

    let status = 500;
    let mensaje = 'Ocurrió un error inesperado. Intenta de nuevo.';
    let detalles: string[] | undefined;
    let codigo: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const r = exception.getResponse() as any;
      if (typeof r?.codigo === 'string') codigo = r.codigo;
      if (typeof r === 'string') mensaje = r;
      else if (Array.isArray(r.message)) {
        mensaje = r.message[0];
        detalles = r.message;
      } else mensaje = r.message ?? mensaje;
    } else {
      const e = exception as { code?: string; message?: string; meta?: any };
      const texto = String(e?.message ?? '');
      if (e?.code === 'P2002') {
        status = 409;
        mensaje = 'Ya existe un registro con esos datos (código, documento o nombre repetido).';
      } else if (e?.code === 'P2025') {
        status = 404;
        mensaje = 'No se encontró el registro pedido.';
      } else if (/deadlock|could not serialize|P2034/i.test(texto) || e?.code === 'P2034') {
        status = 409;
        mensaje = 'Hay mucha actividad al mismo tiempo. Intenta de nuevo.';
      } else if (/check constraint|historico|violates/i.test(texto)) {
        status = 409;
        mensaje = 'Esa operación no está permitida porque rompería una regla de seguridad de los datos.';
        this.log.warn(texto);
      } else {
        this.log.error(texto, (exception as Error)?.stack);
      }
    }

    res.status(status).json({
      statusCode: status,
      error: TITULOS[status] ?? 'Error',
      mensaje,
      ...(detalles ? { detalles } : {}),
      ...(codigo ? { codigo } : {}),
      ruta: req.url,
      fecha: new Date().toISOString(),
    });
  }
}
