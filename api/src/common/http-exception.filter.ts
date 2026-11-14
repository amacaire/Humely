import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Response } from 'express';
import { isSeatLimitError } from '../commercial/seats';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const requestId = randomUUID();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      const parsed =
        typeof body === 'object' && body !== null
          ? (body as Record<string, unknown>)
          : { message: body };

      response.status(status).json({
        statusCode: status,
        code: parsed.code ?? this.defaultCodeForStatus(status),
        message: Array.isArray(parsed.message) ? parsed.message.join(', ') : (parsed.message ?? 'Erreur'),
        // Validation errors per field (common/validation-errors.ts), when the request body was rejected by the DTO.
        ...(parsed.fields && typeof parsed.fields === 'object' ? { fields: parsed.fields } : {}),
        ...(parsed.details && typeof parsed.details === 'object' ? { details: parsed.details } : {}),
        requestId,
      });
      return;
    }

    // The database refused to exceed the organisation's seat cap (trigger employees_seat_limit_*, migration 0098). Whatever code path tried to add a
    // billable collaborator, the answer is the same clear 409 — never a 500.
    if (isSeatLimitError(exception)) {
      const detail = String((exception as { detail?: string; cause?: { detail?: string } }).detail ?? (exception as { cause?: { detail?: string } }).cause?.detail ?? '');
      const limit = Number(/limit=(\d+)/.exec(detail)?.[1]);
      const billable = Number(/billable=(\d+)/.exec(detail)?.[1]);
      response.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        code: 'SEAT_LIMIT_EXCEEDED',
        message: Number.isFinite(limit)
          ? `Votre abonnement couvre ${limit} collaborateur${limit > 1 ? 's' : ''} : cet ajout porterait le total à ${billable}. Augmentez l’effectif depuis Paramètres > Abonnement, ou archivez des collaborateurs inactifs.`
          : 'Cet ajout dépasse le nombre de collaborateurs de votre abonnement. Augmentez l’effectif depuis Paramètres > Abonnement.',
        details: Number.isFinite(limit) ? { limit, billable } : undefined,
        requestId,
      });
      return;
    }

    this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'Une erreur inattendue est survenue.',
      requestId,
    });
  }

  private defaultCodeForStatus(status: number): string {
    switch (status) {
      case HttpStatus.UNAUTHORIZED:
        return 'UNAUTHORIZED';
      case HttpStatus.FORBIDDEN:
        return 'FORBIDDEN';
      case HttpStatus.NOT_FOUND:
        return 'NOT_FOUND';
      case HttpStatus.CONFLICT:
        return 'CONFLICT';
      case HttpStatus.TOO_MANY_REQUESTS:
        return 'RATE_LIMITED';
      default:
        return 'BAD_REQUEST';
    }
  }
}
