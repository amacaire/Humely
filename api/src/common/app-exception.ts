import { HttpException, HttpStatus } from '@nestjs/common';

export class AppException extends HttpException {
  /** `details`: machine-readable context the interface can act on (e.g. which plan includes a missing feature); never shown raw to a person. */
  constructor(code: string, message: string, statusCode: HttpStatus = HttpStatus.BAD_REQUEST, details?: Record<string, unknown>) {
    super({ code, message, ...(details ? { details } : {}) }, statusCode);
  }
}
