import type { IncomingMessage } from 'node:http';
import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { buildErrorResponse, isServerError } from './error-response';

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const request = http.getRequest<IncomingMessage & { id?: string | number }>();
    const response = http.getResponse<Response>();

    const { status, body } = buildErrorResponse(exception, String(request.id ?? ''));
    if (isServerError(status)) {
      this.logger.error({ err: exception, requestId: body.requestId }, 'Request failed');
    }
    response.status(status).json(body);
  }
}
