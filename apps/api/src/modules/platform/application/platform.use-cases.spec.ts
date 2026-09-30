import { describe, expect, it } from 'vitest';
import type { Page, PageRequest } from '../../../core/pagination/page';
import { FixedClock } from '../../identity/application/use-cases/identity.fixtures';
import { RecordingEventPublisher } from '../../identity/application/use-cases/invitation.fixtures';
import { Plan } from '../domain/entities/plan';
import { Subscription, SubscriptionStatus } from '../domain/entities/subscription';
import { Tenant, TenantStatus } from '../domain/entities/tenant';
import {
  PlanNameTakenError,
  PlanNotFoundError,
  PlatformTenantImmutableError,
  SubscriptionAlreadyOpenError,
  TenantCancelledError,
  TenantNotFoundError,
} from '../domain/errors';
import {
  CreatePlanUseCase,
  CreateTenantUseCase,
  StartSubscriptionUseCase,
  UpdatePlanUseCase,
  UpdateSubscriptionUseCase,
  UpdateTenantUseCase,
} from './platform.use-cases';
import type {
  PlanRepository,
  SubscriptionRepository,
  TenantDetail,
  TenantDirectory,
  TenantOverview,
  TenantRepository,
} from './ports';

const NOW = new Date('2026-09-30T12:00:00Z');
const NEXT_MONTH = new Date('2026-10-30T12:00:00Z');

class InMemoryTenants implements TenantRepository, TenantDirectory {
  readonly byId = new Map<string, Tenant>();

  constructor(private readonly platformTenants: string[] = []) {}

  findById(id: string): Promise<Tenant | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  holdsPlatformUsers(id: string): Promise<boolean> {
    return Promise.resolve(this.platformTenants.includes(id));
  }

  save(tenant: Tenant): Promise<void> {
    this.byId.set(tenant.id, tenant);
    return Promise.resolve();
  }

  findPage(_filter: unknown, _page: PageRequest): Promise<Page<TenantOverview>> {
    return Promise.reject(new Error('não usado'));
  }

  findOne(id: string): Promise<TenantDetail | null> {
    const tenant = this.byId.get(id);
    return Promise.resolve(
      tenant
        ? {
            id: tenant.id,
            name: tenant.name,
            status: tenant.status,
            createdAt: tenant.createdAt,
            condominiumCount: 0,
            condominiums: [],
          }
        : null,
    );
  }
}

class InMemoryPlans implements PlanRepository {
  readonly byId = new Map<string, Plan>();

  findById(id: string): Promise<Plan | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  findAll(): Promise<Plan[]> {
    return Promise.resolve([...this.byId.values()]);
  }

  existsWithName(name: string, excludingId?: string): Promise<boolean> {
    return Promise.resolve(
      [...this.byId.values()].some((plan) => plan.name === name && plan.id !== excludingId),
    );
  }

  save(plan: Plan): Promise<void> {
    this.byId.set(plan.id, plan);
    return Promise.resolve();
  }
}

class InMemorySubscriptions implements SubscriptionRepository {
  readonly byId = new Map<string, Subscription>();

  findById(id: string): Promise<Subscription | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  findOpenByTenant(tenantId: string): Promise<Subscription | null> {
    const open = [...this.byId.values()].find(
      (subscription) => subscription.tenantId === tenantId && subscription.isOpen,
    );
    return Promise.resolve(open ?? null);
  }

  save(subscription: Subscription): Promise<void> {
    this.byId.set(subscription.id, subscription);
    return Promise.resolve();
  }
}

function setup(platformTenants: string[] = []) {
  const tenants = new InMemoryTenants(platformTenants);
  const plans = new InMemoryPlans();
  const subscriptions = new InMemorySubscriptions();
  const events = new RecordingEventPublisher();
  const clock = new FixedClock(NOW);
  const essencial = Plan.create({ id: 'plan-1', name: 'Essencial', price: '149.90', now: NOW });
  essencial.pullDomainEvents();
  plans.byId.set(essencial.id, essencial);
  return {
    tenants,
    plans,
    subscriptions,
    events,
    createTenant: new CreateTenantUseCase(tenants, tenants, events, clock),
    updateTenant: new UpdateTenantUseCase(tenants, tenants, events, clock),
    createPlan: new CreatePlanUseCase(plans, events, clock),
    updatePlan: new UpdatePlanUseCase(plans, events, clock),
    startSubscription: new StartSubscriptionUseCase(tenants, plans, subscriptions, events, clock),
    updateSubscription: new UpdateSubscriptionUseCase(plans, subscriptions, events, clock),
  };
}

const subscribe = (tenantId: string) => ({
  tenantId,
  planId: 'plan-1',
  status: SubscriptionStatus.Trialing,
  currentPeriodEnd: NEXT_MONTH,
});

describe('tenants', () => {
  it('cria o tenant ativo e publica a criação depois de gravar', async () => {
    const context = setup();

    const detail = await context.createTenant.execute({ name: 'Administradora Aurora' });

    expect(detail.status).toBe(TenantStatus.Active);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'platform.tenant.created',
    ]);
  });

  it('suspende o tenant cliente', async () => {
    const context = setup();
    const { id } = await context.createTenant.execute({ name: 'Aurora' });

    const detail = await context.updateTenant.execute({
      tenantId: id,
      status: TenantStatus.Suspended,
    });

    expect(detail.status).toBe(TenantStatus.Suspended);
  });

  it('não mexe no tenant que abriga a administração da plataforma', async () => {
    const context = setup(['tenant-plataforma']);
    await context.tenants.save(
      Tenant.create({ id: 'tenant-plataforma', name: 'Plataforma', now: NOW }),
    );

    await expect(
      context.updateTenant.execute({
        tenantId: 'tenant-plataforma',
        status: TenantStatus.Suspended,
      }),
    ).rejects.toBeInstanceOf(PlatformTenantImmutableError);
  });

  it('tenant inexistente responde 404', async () => {
    const context = setup();

    await expect(
      context.updateTenant.execute({ tenantId: 'sumiu', name: 'Outro' }),
    ).rejects.toBeInstanceOf(TenantNotFoundError);
  });
});

describe('planos', () => {
  it('recusa nome de plano repetido, na criação e na edição', async () => {
    const context = setup();
    const premium = await context.createPlan.execute({ name: 'Premium', price: '299' });

    await expect(
      context.createPlan.execute({ name: 'Essencial', price: '99' }),
    ).rejects.toBeInstanceOf(PlanNameTakenError);
    await expect(
      context.updatePlan.execute({ planId: premium.id, name: 'Essencial' }),
    ).rejects.toBeInstanceOf(PlanNameTakenError);
  });

  it('edita o preço e publica o antes e o depois', async () => {
    const context = setup();

    const plan = await context.updatePlan.execute({ planId: 'plan-1', price: '169.9' });

    expect(plan.price.value).toBe('169.90');
    expect(context.events.published).toMatchObject([
      { name: 'platform.plan.updated', before: { price: '149.90' }, after: { price: '169.90' } },
    ]);
  });
});

describe('assinaturas', () => {
  it('abre a assinatura e recusa a segunda enquanto a primeira estiver aberta', async () => {
    const context = setup();
    const { id } = await context.createTenant.execute({ name: 'Aurora' });

    const first = await context.startSubscription.execute(subscribe(id));
    await expect(context.startSubscription.execute(subscribe(id))).rejects.toBeInstanceOf(
      SubscriptionAlreadyOpenError,
    );

    await context.updateSubscription.execute({
      subscriptionId: first.id,
      status: SubscriptionStatus.Cancelled,
    });
    const second = await context.startSubscription.execute(subscribe(id));
    expect(second.isOpen).toBe(true);
  });

  it('recusa plano inexistente, tenant cancelado e tenant da plataforma', async () => {
    const context = setup(['tenant-plataforma']);
    const { id } = await context.createTenant.execute({ name: 'Aurora' });
    await context.tenants.save(
      Tenant.create({ id: 'tenant-plataforma', name: 'Plataforma', now: NOW }),
    );

    await expect(
      context.startSubscription.execute({ ...subscribe(id), planId: 'plano-sumido' }),
    ).rejects.toBeInstanceOf(PlanNotFoundError);
    await expect(
      context.startSubscription.execute(subscribe('tenant-plataforma')),
    ).rejects.toBeInstanceOf(PlatformTenantImmutableError);

    await context.updateTenant.execute({ tenantId: id, status: TenantStatus.Cancelled });
    await expect(context.startSubscription.execute(subscribe(id))).rejects.toBeInstanceOf(
      TenantCancelledError,
    );
  });

  it('troca de plano confere se o plano novo existe', async () => {
    const context = setup();
    const { id } = await context.createTenant.execute({ name: 'Aurora' });
    const subscription = await context.startSubscription.execute(subscribe(id));

    await expect(
      context.updateSubscription.execute({ subscriptionId: subscription.id, planId: 'sumiu' }),
    ).rejects.toBeInstanceOf(PlanNotFoundError);
  });
});
