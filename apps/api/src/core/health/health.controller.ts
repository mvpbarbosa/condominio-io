import { Controller, Get } from '@nestjs/common';

export interface LivenessResponse {
  status: 'ok';
}

@Controller('health')
export class HealthController {
  // Liveness: apenas confirma que o processo responde. Readiness (Postgres/Redis/filas)
  // entra junto com a infraestrutura correspondente — ver docs/06-observability.md.
  @Get('live')
  live(): LivenessResponse {
    return { status: 'ok' };
  }
}
