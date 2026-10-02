import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { TenantInvalidTransitionError } from '../errors';
import { TenantCreated } from '../events/tenant-created.event';
import { TenantUpdated } from '../events/tenant-updated.event';

export enum TenantStatus {
  Active = 'ACTIVE',
  Suspended = 'SUSPENDED',
  Cancelled = 'CANCELLED',
}

// Cancelado é definitivo: cliente que volta vira um tenant novo, com dados separados.
const TRANSITIONS: Record<TenantStatus, TenantStatus[]> = {
  [TenantStatus.Active]: [TenantStatus.Suspended, TenantStatus.Cancelled],
  [TenantStatus.Suspended]: [TenantStatus.Active, TenantStatus.Cancelled],
  [TenantStatus.Cancelled]: [],
};

const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 120;

export interface TenantProps {
  name: string;
  status: TenantStatus;
  createdAt: Date;
}

function normalizeName(name: string): string {
  const normalized = name.trim().replace(/\s+/g, ' ');
  if (normalized.length < MIN_NAME_LENGTH || normalized.length > MAX_NAME_LENGTH) {
    throw new InvalidValueError('name', 'tamanho fora do permitido');
  }
  return normalized;
}

// Cliente da plataforma e fronteira de isolamento dos dados (RN-001).
export class Tenant extends AggregateRoot {
  private constructor(
    id: string,
    private props: TenantProps,
  ) {
    super(id);
  }

  static create(input: { id?: string; name: string; now: Date }): Tenant {
    const tenant = new Tenant(input.id ?? randomUUID(), {
      name: normalizeName(input.name),
      status: TenantStatus.Active,
      createdAt: input.now,
    });
    tenant.record(new TenantCreated(tenant.id, tenant.props.name, input.now));
    return tenant;
  }

  static restore(id: string, props: TenantProps): Tenant {
    return new Tenant(id, props);
  }

  update(changes: { name?: string; status?: TenantStatus }, now: Date): void {
    const before = { name: this.props.name, status: this.props.status };
    const name = changes.name === undefined ? before.name : normalizeName(changes.name);
    const status = changes.status ?? before.status;
    if (status !== before.status && !TRANSITIONS[before.status].includes(status)) {
      throw new TenantInvalidTransitionError(before.status, status);
    }
    if (name === before.name && status === before.status) return;

    this.props = { ...this.props, name, status };
    this.record(new TenantUpdated(this.id, before, { name, status }, now));
  }

  get name(): string {
    return this.props.name;
  }

  get status(): TenantStatus {
    return this.props.status;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
