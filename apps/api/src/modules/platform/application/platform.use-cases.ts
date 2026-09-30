import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Page, PageRequest } from '../../../core/pagination/page';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../shared/application/domain-event-publisher';
import { CLOCK, type Clock } from '../../identity/application/ports/clock';
import { Plan } from '../domain/entities/plan';
import { Subscription, type SubscriptionStatus } from '../domain/entities/subscription';
import { Tenant, TenantStatus } from '../domain/entities/tenant';
import {
  PlanNameTakenError,
  PlanNotFoundError,
  PlatformTenantImmutableError,
  SubscriptionAlreadyOpenError,
  SubscriptionNotFoundError,
  TenantCancelledError,
  TenantNotFoundError,
} from '../domain/errors';
import {
  PLAN_REPOSITORY,
  type PlanRepository,
  SUBSCRIPTION_REPOSITORY,
  type SubscriptionRepository,
  TENANT_DIRECTORY,
  TENANT_REPOSITORY,
  type TenantDetail,
  type TenantDirectory,
  type TenantOverview,
  type TenantRepository,
} from './ports';

async function detailOf(directory: TenantDirectory, tenantId: string): Promise<TenantDetail> {
  const detail = await directory.findOne(tenantId);
  if (!detail) {
    throw new TenantNotFoundError();
  }
  return detail;
}

@Injectable()
export class CreateTenantUseCase {
  constructor(
    @Inject(TENANT_REPOSITORY) private readonly tenants: TenantRepository,
    @Inject(TENANT_DIRECTORY) private readonly directory: TenantDirectory,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: { name: string }): Promise<TenantDetail> {
    const tenant = Tenant.create({ name: command.name, now: this.clock.now() });
    await this.tenants.save(tenant);
    await this.events.publishAll(tenant.pullDomainEvents());
    return detailOf(this.directory, tenant.id);
  }
}

@Injectable()
export class ListTenantsUseCase {
  constructor(@Inject(TENANT_DIRECTORY) private readonly directory: TenantDirectory) {}

  execute(filter: { status?: TenantStatus }, page: PageRequest): Promise<Page<TenantOverview>> {
    return this.directory.findPage(filter, page);
  }
}

@Injectable()
export class GetTenantUseCase {
  constructor(@Inject(TENANT_DIRECTORY) private readonly directory: TenantDirectory) {}

  execute(tenantId: string): Promise<TenantDetail> {
    return detailOf(this.directory, tenantId);
  }
}

// Suspender ou cancelar corta o acesso dos usuários do tenant no login, no refresh e nas rotas de
// condomínio (ADR-0021).
@Injectable()
export class UpdateTenantUseCase {
  constructor(
    @Inject(TENANT_REPOSITORY) private readonly tenants: TenantRepository,
    @Inject(TENANT_DIRECTORY) private readonly directory: TenantDirectory,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: {
    tenantId: string;
    name?: string;
    status?: TenantStatus;
  }): Promise<TenantDetail> {
    const tenant = await this.tenants.findById(command.tenantId);
    if (!tenant) {
      throw new TenantNotFoundError();
    }
    if (await this.tenants.holdsPlatformUsers(tenant.id)) {
      throw new PlatformTenantImmutableError();
    }

    tenant.update({ name: command.name, status: command.status }, this.clock.now());
    await this.tenants.save(tenant);
    await this.events.publishAll(tenant.pullDomainEvents());
    return detailOf(this.directory, tenant.id);
  }
}

@Injectable()
export class CreatePlanUseCase {
  constructor(
    @Inject(PLAN_REPOSITORY) private readonly plans: PlanRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: {
    name: string;
    price: string;
    limits?: Record<string, unknown>;
  }): Promise<Plan> {
    const plan = Plan.create({ ...command, now: this.clock.now() });
    if (await this.plans.existsWithName(plan.name)) {
      throw new PlanNameTakenError();
    }
    await this.plans.save(plan);
    await this.events.publishAll(plan.pullDomainEvents());
    return plan;
  }
}

@Injectable()
export class ListPlansUseCase {
  constructor(@Inject(PLAN_REPOSITORY) private readonly plans: PlanRepository) {}

  execute(): Promise<Plan[]> {
    return this.plans.findAll();
  }
}

@Injectable()
export class UpdatePlanUseCase {
  constructor(
    @Inject(PLAN_REPOSITORY) private readonly plans: PlanRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: {
    planId: string;
    name?: string;
    price?: string;
    limits?: Record<string, unknown>;
  }): Promise<Plan> {
    const plan = await this.plans.findById(command.planId);
    if (!plan) {
      throw new NotFoundException('Plan not found');
    }
    plan.update(command, this.clock.now());
    if (await this.plans.existsWithName(plan.name, plan.id)) {
      throw new PlanNameTakenError();
    }
    await this.plans.save(plan);
    await this.events.publishAll(plan.pullDomainEvents());
    return plan;
  }
}

@Injectable()
export class StartSubscriptionUseCase {
  constructor(
    @Inject(TENANT_REPOSITORY) private readonly tenants: TenantRepository,
    @Inject(PLAN_REPOSITORY) private readonly plans: PlanRepository,
    @Inject(SUBSCRIPTION_REPOSITORY) private readonly subscriptions: SubscriptionRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: {
    tenantId: string;
    planId: string;
    status: SubscriptionStatus;
    currentPeriodEnd: Date;
  }): Promise<Subscription> {
    const tenant = await this.tenants.findById(command.tenantId);
    if (!tenant) {
      throw new TenantNotFoundError();
    }
    if (await this.tenants.holdsPlatformUsers(tenant.id)) {
      throw new PlatformTenantImmutableError();
    }
    if (tenant.status === TenantStatus.Cancelled) {
      throw new TenantCancelledError();
    }
    if (!(await this.plans.findById(command.planId))) {
      throw new PlanNotFoundError('planId');
    }
    // O índice único parcial é a garantia; esta checagem só responde cedo e com erro claro.
    if (await this.subscriptions.findOpenByTenant(tenant.id)) {
      throw new SubscriptionAlreadyOpenError();
    }

    const subscription = Subscription.start({ ...command, now: this.clock.now() });
    await this.subscriptions.save(subscription);
    await this.events.publishAll(subscription.pullDomainEvents());
    return subscription;
  }
}

// A cobrança é externa: a plataforma registra aqui o que o provedor informou (ADR-0021).
@Injectable()
export class UpdateSubscriptionUseCase {
  constructor(
    @Inject(PLAN_REPOSITORY) private readonly plans: PlanRepository,
    @Inject(SUBSCRIPTION_REPOSITORY) private readonly subscriptions: SubscriptionRepository,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: {
    subscriptionId: string;
    status?: SubscriptionStatus;
    currentPeriodEnd?: Date;
    planId?: string;
  }): Promise<Subscription> {
    const subscription = await this.subscriptions.findById(command.subscriptionId);
    if (!subscription) {
      throw new SubscriptionNotFoundError();
    }
    if (command.planId && !(await this.plans.findById(command.planId))) {
      throw new PlanNotFoundError('planId');
    }

    subscription.update(command, this.clock.now());
    await this.subscriptions.save(subscription);
    await this.events.publishAll(subscription.pullDomainEvents());
    return subscription;
  }
}
