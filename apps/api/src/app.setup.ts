import { INestApplication } from '@nestjs/common';

export const API_PREFIX = 'api/v1';

// Health checks ficam fora do prefixo versionado: são contrato de infraestrutura, não de produto.
export const UNVERSIONED_ROUTES = ['health/live', 'health/ready'];

export function configureApp(app: INestApplication): void {
  app.setGlobalPrefix(API_PREFIX, { exclude: UNVERSIONED_ROUTES });
  app.enableShutdownHooks();
}
