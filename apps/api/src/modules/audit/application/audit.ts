import { Inject, Injectable } from '@nestjs/common';
import type { Page, PageRequest } from '../../../core/pagination/page';

export const AUDIT_REPOSITORY = Symbol('AuditRepository');

// Registro append-only: nunca é editado nem apagado (docs/01, tabela de aggregates).
export interface AuditEntry {
  tenantId: string;
  condominiumId?: string;
  // Ausente quando a ação veio de um job, sem usuário por trás.
  actorUserId?: string;
  action: string;
  resource: string;
  resourceId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  requestId: string;
  createdAt: Date;
}

export interface AuditRecord extends AuditEntry {
  id: string;
  actorName?: string;
}

export interface AuditFilter {
  condominiumId: string;
  resource?: string;
  resourceId?: string;
  actorUserId?: string;
  from?: Date;
  to?: Date;
}

export interface AuditRepository {
  append(entry: AuditEntry): Promise<void>;
  findPage(filter: AuditFilter, page: PageRequest): Promise<Page<AuditRecord>>;
}

@Injectable()
export class ListAuditLogsUseCase {
  constructor(@Inject(AUDIT_REPOSITORY) private readonly audit: AuditRepository) {}

  execute(filter: AuditFilter, page: PageRequest): Promise<Page<AuditRecord>> {
    return this.audit.findPage(filter, page);
  }
}
