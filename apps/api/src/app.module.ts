import { type MiddlewareConsumer, Module, type NestModule, RequestMethod } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_PIPE } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { AppConfigService } from './core/config/app-config';
import { validateEnv } from './core/config/env.validation';
import { RequestContextMiddleware } from './core/context/request-context.middleware';
import { DatabaseModule } from './core/database/database.module';
import { EventsModule } from './core/events/events.module';
import { HttpExceptionFilter } from './core/errors/http-exception.filter';
import { QueuesModule } from './core/queues/queues.module';
import { HealthModule } from './core/health/health.module';
import { LoggingModule } from './core/logging/logging.module';
import { MailModule } from './core/mail/mail.module';
import { RedisModule } from './core/redis/redis.module';
import { CondominiumModule } from './modules/condominium/condominium.module';
import { AuditModule } from './modules/audit/audit.module';
import { PlatformModule } from './modules/platform/platform.module';
import { ParkingModule } from './modules/parking/parking.module';
import { CommunicationModule } from './modules/communication/communication.module';
import { IdentityModule } from './modules/identity/identity.module';
import { NotificationModule } from './modules/notification/notification.module';
import { PeopleModule } from './modules/people/people.module';
import { ReservationModule } from './modules/reservation/reservation.module';
import { SpaceModule } from './modules/space/space.module';
import { createValidationPipe } from './core/validation/validation-pipe';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, cache: true, validate: validateEnv }),
    LoggingModule,
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfigService) => ({
        throttlers: [
          {
            ttl: config.get('RATE_LIMIT_TTL_MS', { infer: true }),
            limit: config.get('RATE_LIMIT_MAX', { infer: true }),
          },
        ],
      }),
    }),
    DatabaseModule,
    EventsModule,
    RedisModule,
    MailModule,
    QueuesModule,
    HealthModule,
    IdentityModule,
    CondominiumModule,
    PeopleModule,
    SpaceModule,
    ReservationModule,
    CommunicationModule,
    NotificationModule,
    AuditModule,
    PlatformModule,
    ParkingModule,
  ],
  providers: [
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_GUARD, useClass: ThrottlerGuard },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply(RequestContextMiddleware)
      .forRoutes({ path: '*path', method: RequestMethod.ALL });
  }
}
