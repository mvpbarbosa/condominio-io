import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module';
import { AUDIT_REPOSITORY, ListAuditLogsUseCase } from './application/audit';
import { AuditEventsListener } from './infrastructure/audit-events.listener';
import { PrismaAuditRepository } from './infrastructure/prisma-audit.repository';
import { AuditLogsController } from './presentation/audit-logs.controller';

@Module({
  imports: [IdentityModule],
  controllers: [AuditLogsController],
  providers: [
    ListAuditLogsUseCase,
    AuditEventsListener,
    { provide: AUDIT_REPOSITORY, useClass: PrismaAuditRepository },
  ],
})
export class AuditModule {}
