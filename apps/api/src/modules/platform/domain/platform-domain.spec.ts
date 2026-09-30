import { describe, expect, it } from 'vitest';
import { Plan } from './entities/plan';
import { Subscription, SubscriptionStatus } from './entities/subscription';
import { Tenant, TenantStatus } from './entities/tenant';
import { Price } from './value-objects/price';

const NOW = new Date('2026-09-30T12:00:00Z');
const NEXT_MONTH = new Date('2026-10-30T12:00:00Z');

describe('Price', () => {
  it('normaliza para duas casas', () => {
    expect(Price.create('99').value).toBe('99.00');
    expect(Price.create(' 99.9 ').value).toBe('99.90');
    expect(Price.create('0019.99').value).toBe('19.99');
  });

  it.each(['-1', '1.999', 'abc', '', '123456789'])('recusa %j', (raw) => {
    expect(() => Price.create(raw)).toThrow(expect.objectContaining({ field: 'price' }));
  });
});

describe('Tenant', () => {
  it('nasce ativo e registra a criação', () => {
    const tenant = Tenant.create({ name: '  Residencial   Aurora ', now: NOW });

    expect(tenant.name).toBe('Residencial Aurora');
    expect(tenant.status).toBe(TenantStatus.Active);
    expect(tenant.pullDomainEvents().map((event) => event.name)).toEqual([
      'platform.tenant.created',
    ]);
  });

  it('suspende, reativa e registra o antes e o depois', () => {
    const tenant = Tenant.create({ name: 'Aurora', now: NOW });
    tenant.pullDomainEvents();

    tenant.update({ status: TenantStatus.Suspended }, NOW);
    tenant.update({ status: TenantStatus.Active, name: 'Aurora Parque' }, NOW);

    expect(tenant.pullDomainEvents()).toMatchObject([
      { before: { status: 'ACTIVE' }, after: { status: 'SUSPENDED' } },
      { before: { name: 'Aurora', status: 'SUSPENDED' }, after: { name: 'Aurora Parque' } },
    ]);
  });

  it('cancelado é definitivo', () => {
    const tenant = Tenant.create({ name: 'Aurora', now: NOW });
    tenant.update({ status: TenantStatus.Cancelled }, NOW);

    expect(() => tenant.update({ status: TenantStatus.Active }, NOW)).toThrow(
      expect.objectContaining({ code: 'TENANT_INVALID_TRANSITION' }),
    );
  });

  it('mesmo nome e mesma situação não geram evento', () => {
    const tenant = Tenant.create({ name: 'Aurora', now: NOW });
    tenant.pullDomainEvents();

    tenant.update({ name: 'Aurora', status: TenantStatus.Active }, NOW);

    expect(tenant.pullDomainEvents()).toEqual([]);
  });
});

describe('Plan', () => {
  it('guarda preço normalizado e limites opacos', () => {
    const plan = Plan.create({
      name: 'Essencial',
      price: '149.9',
      limits: { units: 80 },
      now: NOW,
    });

    expect(plan.price.value).toBe('149.90');
    expect(plan.limits).toEqual({ units: 80 });
    expect(plan.pullDomainEvents()).toMatchObject([
      { name: 'platform.plan.created', before: undefined, after: { price: '149.90' } },
    ]);
  });

  it('edição registra antes e depois, e edição sem mudança não registra nada', () => {
    const plan = Plan.create({ name: 'Essencial', price: '149.90', now: NOW });
    plan.pullDomainEvents();

    plan.update({ price: '149.9' }, NOW);
    expect(plan.pullDomainEvents()).toEqual([]);

    plan.update({ price: '169.90', limits: { units: 120 } }, NOW);
    expect(plan.pullDomainEvents()).toMatchObject([
      {
        name: 'platform.plan.updated',
        before: { price: '149.90', limits: {} },
        after: { price: '169.90', limits: { units: 120 } },
      },
    ]);
  });
});

describe('Subscription', () => {
  const start = (status = SubscriptionStatus.Trialing) =>
    Subscription.start({
      tenantId: 'tenant-1',
      planId: 'plan-1',
      status,
      currentPeriodEnd: NEXT_MONTH,
      now: NOW,
    });

  it('começa em teste ou ativa, com o fim do período no futuro', () => {
    expect(start().isOpen).toBe(true);
    expect(() => start(SubscriptionStatus.PastDue)).toThrow(
      expect.objectContaining({ field: 'status' }),
    );
    expect(() =>
      Subscription.start({
        tenantId: 'tenant-1',
        planId: 'plan-1',
        status: SubscriptionStatus.Active,
        currentPeriodEnd: NOW,
        now: NOW,
      }),
    ).toThrow(expect.objectContaining({ field: 'currentPeriodEnd' }));
  });

  it('segue o que a cobrança externa informa e registra cada mudança', () => {
    const subscription = start();
    subscription.pullDomainEvents();

    subscription.update({ status: SubscriptionStatus.Active }, NOW);
    subscription.update({ status: SubscriptionStatus.PastDue }, NOW);
    subscription.update({ status: SubscriptionStatus.Active, planId: 'plan-2' }, NOW);

    expect(subscription.pullDomainEvents()).toMatchObject([
      { after: { status: 'ACTIVE' } },
      { after: { status: 'PAST_DUE' } },
      { before: { planId: 'plan-1' }, after: { status: 'ACTIVE', planId: 'plan-2' } },
    ]);
  });

  it('não volta a teste e não muda depois de cancelada', () => {
    const subscription = start(SubscriptionStatus.Active);

    expect(() => subscription.update({ status: SubscriptionStatus.Trialing }, NOW)).toThrow(
      expect.objectContaining({ code: 'SUBSCRIPTION_INVALID_TRANSITION' }),
    );
    subscription.update({ status: SubscriptionStatus.Cancelled }, NOW);
    expect(subscription.isOpen).toBe(false);
    expect(() => subscription.update({ currentPeriodEnd: NEXT_MONTH }, NOW)).toThrow(
      expect.objectContaining({ code: 'SUBSCRIPTION_INVALID_TRANSITION' }),
    );
  });
});
