import { Module } from '@nestjs/common';
import { DatabaseModule } from './core/database/database.module';
import { HealthModule } from './core/health/health.module';

@Module({
  imports: [DatabaseModule, HealthModule],
})
export class AppModule {}
