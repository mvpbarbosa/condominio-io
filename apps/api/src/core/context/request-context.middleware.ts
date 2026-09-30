import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Injectable, type NestMiddleware } from '@nestjs/common';
import { RequestContext } from './request-context';

// Roda depois do middleware do pino, que já atribuiu o request id; reaproveita o mesmo id para log
// e auditoria apontarem para a mesma requisição.
@Injectable()
export class RequestContextMiddleware implements NestMiddleware {
  use(
    request: IncomingMessage & { id?: unknown },
    _response: ServerResponse,
    next: () => void,
  ): void {
    const requestId = typeof request.id === 'string' ? request.id : randomUUID();
    RequestContext.run({ requestId }, next);
  }
}
