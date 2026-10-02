import { Controller, Get, Header } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HealthCheckResult, HealthCheckService, PrismaHealthIndicator } from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { PrismaService } from '../database/prisma.service';
import { ErrorResponseDto } from '../errors/error-response.dto';
import { QueueHealthIndicator } from './queue.health';
import { RedisHealthIndicator } from './redis.health';

export interface LivenessResponse {
  status: 'ok';
}

const DEPENDENCY_TIMEOUT_MS = 3000;

@ApiTags('health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaHealth: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
    private readonly redisHealth: RedisHealthIndicator,
    private readonly queueHealth: QueueHealthIndicator,
  ) {}

  @Get('live')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Liveness: o processo está respondendo' })
  @ApiOkResponse({ schema: { example: { status: 'ok' } } })
  live(): LivenessResponse {
    return { status: 'ok' };
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Readiness: Postgres, Redis e filas acessíveis' })
  @ApiOkResponse({
    schema: {
      example: { status: 'ok', info: { database: { status: 'up' }, redis: { status: 'up' } } },
    },
  })
  @ApiServiceUnavailableResponse({ type: ErrorResponseDto })
  ready(): Promise<HealthCheckResult> {
    return this.health.check([
      () =>
        this.prismaHealth.pingCheck('database', this.prisma, { timeout: DEPENDENCY_TIMEOUT_MS }),
      () => this.redisHealth.isHealthy('redis', DEPENDENCY_TIMEOUT_MS),
      () => this.queueHealth.isHealthy('queues', DEPENDENCY_TIMEOUT_MS),
    ]);
  }
}
