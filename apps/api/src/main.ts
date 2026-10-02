import { startTelemetry } from './core/telemetry/telemetry';

// Iniciado antes de carregar o NestJS: as instrumentações só aplicam patch em módulos
// carregados depois do SDK.
const telemetry = startTelemetry();

import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import type { AppConfigService } from './core/config/app-config';
import { setupSwagger } from './core/openapi/swagger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const logger = app.get(Logger);
  app.useLogger(logger);

  const config = app.get<AppConfigService>(ConfigService);
  configureApp(app, config);
  if (config.get('SWAGGER_ENABLED', { infer: true })) {
    setupSwagger(app);
  }

  if (telemetry) {
    app.enableShutdownHooks();
    const stopTelemetry = (): void => {
      void telemetry.shutdown();
    };
    process.once('SIGTERM', stopTelemetry);
    process.once('SIGINT', stopTelemetry);
    logger.log('OpenTelemetry enabled', 'Bootstrap');
  }

  const port = config.get('PORT', { infer: true });
  await app.listen(port);
  logger.log(`API listening on port ${port}`, 'Bootstrap');
}

void bootstrap();
