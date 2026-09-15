import { Global, Inject, Logger, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Redis } from 'ioredis';
import type { AppConfigService } from '../config/app-config';

export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [ConfigService],
      useFactory: (config: AppConfigService): Redis => {
        const logger = new Logger('Redis');
        const client = new Redis(config.get('REDIS_URL', { infer: true }), {
          lazyConnect: true,
          connectTimeout: 3000,
          maxRetriesPerRequest: 1,
        });
        let unavailable = false;
        client.on('error', (error: NodeJS.ErrnoException) => {
          if (unavailable) return;
          unavailable = true;
          logger.warn(`Redis unavailable: ${error.code ?? (error.message || error.name)}`);
        });
        client.on('ready', () => {
          if (!unavailable) return;
          unavailable = false;
          logger.log('Redis connection restored');
        });
        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnApplicationShutdown {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  onApplicationShutdown(): void {
    this.redis.disconnect();
  }
}
