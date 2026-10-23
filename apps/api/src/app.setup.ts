import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import type { AppConfigService } from './core/config/app-config';
import { NodeEnv } from './core/config/env.validation';
import { IMAGE_CONTENT_TYPES } from './modules/communication/domain/entities/communication-image';

export const API_PREFIX = 'api/v1';

export const UNVERSIONED_ROUTES = ['health/live', 'health/ready'];

export function configureApp(app: INestApplication, config: AppConfigService): void {
  const isProduction = config.get('NODE_ENV', { infer: true }) === NodeEnv.Production;

  app.setGlobalPrefix(API_PREFIX, { exclude: UNVERSIONED_ROUTES });
  // O Swagger UI depende de scripts inline; fora de produção a CSP é relaxada para servi-lo.
  app.use(helmet({ contentSecurityPolicy: isProduction ? undefined : false }));
  app.enableCors({ origin: config.get('CORS_ORIGINS', { infer: true }), credentials: true });
  const trustedProxies = config.get('TRUST_PROXY', { infer: true });
  if (trustedProxies.length > 0) {
    const express = app.getHttpAdapter().getInstance() as {
      set(key: string, value: unknown): void;
    };
    express.set('trust proxy', trustedProxies);
  }
  // Imagem de comunicado chega em binário (ADR-0032). O limite fica acima do 1 MB do domínio para
  // a imagem grande receber o erro com code, e não o do parser; o JSON segue com o padrão de 100 KB.
  (app as NestExpressApplication).useBodyParser('raw', {
    type: [...IMAGE_CONTENT_TYPES],
    limit: '2mb',
  });
  app.enableShutdownHooks();
}
