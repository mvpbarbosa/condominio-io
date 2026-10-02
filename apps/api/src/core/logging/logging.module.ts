import type { IncomingMessage, ServerResponse } from 'node:http';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { LoggerModule } from 'nestjs-pino';
import type { AppConfigService } from '../config/app-config';
import { NodeEnv } from '../config/env.validation';
import { REDACTED, REDACTED_LOG_PATHS, sanitizeUrl } from './log-sanitizer';
import { REQUEST_ID_HEADER, resolveRequestId } from './request-id';
import { activeTraceContext } from './trace-context';

@Module({
  imports: [
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => ({
        pinoHttp: {
          level: config.get('LOG_LEVEL', { infer: true }),
          genReqId: (req: IncomingMessage, res: ServerResponse) => {
            const requestId = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
            res.setHeader(REQUEST_ID_HEADER, requestId);
            return requestId;
          },
          customProps: (req: IncomingMessage & { id?: unknown }) => ({ requestId: req.id }),
          mixin: () => activeTraceContext(),
          redact: { paths: REDACTED_LOG_PATHS, censor: REDACTED },
          serializers: {
            req: (req: { method: string; url: string }) => ({
              method: req.method,
              url: sanitizeUrl(req.url),
            }),
            res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
          },
          autoLogging: {
            ignore: (req: IncomingMessage) => req.url?.startsWith('/health/') ?? false,
          },
          transport:
            config.get('NODE_ENV', { infer: true }) === NodeEnv.Development
              ? { target: 'pino-pretty', options: { singleLine: true } }
              : undefined,
        },
      }),
    }),
  ],
})
export class LoggingModule {}
