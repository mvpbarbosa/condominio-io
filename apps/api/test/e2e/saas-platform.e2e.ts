import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  createPrisma,
  E2E_ADDRESS,
  E2E_ONBOARDING_PREFIX,
  E2E_PASSWORD,
  E2E_PLAN_PREFIX,
  E2E_PLATFORM_EMAIL,
  E2E_SINDICO_EMAIL,
} from './support/fixtures';
import { authHeaders, login, type Session } from './support/session';
import { uniqueCpf } from './support/cpf';

interface TenantBody {
  id: string;
  name: string;
  status: string;
  condominiumCount: number;
  subscription?: { id: string; planName: string; status: string };
  condominiums?: { id: string; name: string }[];
}

function tag(): string {
  return `${Date.now() % 1_000_000}`;
}

const inThirtyDays = () => new Date(Date.now() + 30 * 86_400_000).toISOString();

async function code(response: { json: () => Promise<unknown> }): Promise<string> {
  return ((await response.json()) as { code: string }).code;
}

async function managerLogin(request: APIRequestContext, email: string) {
  return request.post('/api/v1/auth/login', { data: { email, password: E2E_PASSWORD } });
}

// Cada execução cria o próprio cliente, com prefixo que o seed apaga na próxima execução.
test.describe.configure({ mode: 'serial' });

test.describe('Plataforma SaaS', () => {
  const run = tag();
  const managerEmail = `sindica-onboarding-${run}@condominio.io`;
  let platform: Session;
  let tenantId: string;
  let planId: string;
  let subscriptionId: string;
  let condominiumId: string;
  let manager: Session;

  test.beforeAll(async ({ request }) => {
    platform = await login(request, E2E_PLATFORM_EMAIL);
  });

  test('plataforma monta o cliente: plano, tenant, assinatura e condomínio', async ({
    request,
  }) => {
    const headers = authHeaders(platform);
    const plan = await request.post('/api/v1/platform/plans', {
      headers,
      data: { name: `${E2E_PLAN_PREFIX} ${run}`, price: '149.9', limits: { units: 80 } },
    });
    expect(plan.status()).toBe(201);
    const planBody = (await plan.json()) as { id: string; price: string };
    planId = planBody.id;
    expect(planBody.price).toBe('149.90');
    const repeated = await request.post('/api/v1/platform/plans', {
      headers,
      data: { name: `${E2E_PLAN_PREFIX} ${run}`, price: '99' },
    });
    expect(repeated.status()).toBe(409);
    expect(await code(repeated)).toBe('PLAN_NAME_TAKEN');

    const tenant = await request.post('/api/v1/platform/tenants', {
      headers,
      data: { name: `${E2E_ONBOARDING_PREFIX} ${run}` },
    });
    expect(tenant.status()).toBe(201);
    tenantId = ((await tenant.json()) as TenantBody).id;

    const subscription = await request.post(`/api/v1/platform/tenants/${tenantId}/subscriptions`, {
      headers,
      data: { planId, status: 'TRIALING', currentPeriodEnd: inThirtyDays() },
    });
    expect(subscription.status()).toBe(201);
    subscriptionId = ((await subscription.json()) as { id: string }).id;
    const second = await request.post(`/api/v1/platform/tenants/${tenantId}/subscriptions`, {
      headers,
      data: { planId, status: 'ACTIVE', currentPeriodEnd: inThirtyDays() },
    });
    expect(second.status()).toBe(409);
    expect(await code(second)).toBe('SUBSCRIPTION_ALREADY_OPEN');

    const condominium = await request.post('/api/v1/condominiums', {
      headers,
      data: {
        tenantId,
        name: 'Residencial Onboarding',
        legalName: 'Residencial Onboarding LTDA',
        document: '11.444.777/0001-61',
        address: E2E_ADDRESS,
      },
    });
    expect(condominium.status()).toBe(201);
    condominiumId = ((await condominium.json()) as { id: string }).id;

    const detail = await request.get(`/api/v1/platform/tenants/${tenantId}`, { headers });
    expect((await detail.json()) as TenantBody).toMatchObject({
      status: 'ACTIVE',
      condominiumCount: 1,
      condominiums: [{ id: condominiumId, name: 'Residencial Onboarding' }],
      subscription: {
        id: subscriptionId,
        planName: `${E2E_PLAN_PREFIX} ${run}`,
        status: 'TRIALING',
      },
    });
  });

  test('plataforma convida o primeiro administrador, que entra gerindo o condomínio', async ({
    request,
  }) => {
    const invitation = await request.post(
      `/api/v1/platform/condominiums/${condominiumId}/invitations`,
      {
        headers: authHeaders(platform),
        data: { fullName: 'Administradora Onboarding', email: managerEmail, cpf: uniqueCpf() },
      },
    );
    expect(invitation.status()).toBe(201);
    const { token, roleId } = (await invitation.json()) as { token: string; roleId: string };
    expect(roleId).toBeTruthy();

    const accepted = await request.post(`/api/v1/invitations/${token}/accept`, {
      data: { password: E2E_PASSWORD },
    });
    expect(accepted.status()).toBe(200);
    manager = (await accepted.json()) as Session;

    const members = await request.get('/api/v1/members', {
      headers: authHeaders(manager, condominiumId),
    });
    expect(members.status()).toBe(200);
    const { data } = (await members.json()) as {
      data: { email: string; roles: { name: string }[] }[];
    };
    expect(data).toMatchObject([{ email: managerEmail, roles: [{ name: 'administrador' }] }]);

    // A plataforma cria e convida, mas não entra no condomínio (RN-071/072).
    const outsider = await request.get('/api/v1/members', {
      headers: authHeaders(platform, condominiumId),
    });
    expect(outsider.status()).toBe(403);
  });

  test('suspender o tenant corta o acesso dos usuários, e reativar devolve', async ({
    request,
  }) => {
    const headers = authHeaders(platform);
    const suspended = await request.patch(`/api/v1/platform/tenants/${tenantId}`, {
      headers,
      data: { status: 'SUSPENDED' },
    });
    expect(suspended.status()).toBe(200);

    const blockedRoute = await request.get('/api/v1/members', {
      headers: authHeaders(manager, condominiumId),
    });
    const blockedLogin = await managerLogin(request, managerEmail);
    const blockedRefresh = await request.post('/api/v1/auth/refresh', {
      data: { refreshToken: manager.refreshToken },
    });
    expect(blockedRoute.status()).toBe(403);
    expect(blockedLogin.status()).toBe(403);
    expect(await code(blockedLogin)).toBe('TENANT_ACCESS_BLOCKED');
    expect(blockedRefresh.status()).toBe(403);
    expect(await code(blockedRefresh)).toBe('TENANT_ACCESS_BLOCKED');

    const reactivated = await request.patch(`/api/v1/platform/tenants/${tenantId}`, {
      headers,
      data: { status: 'ACTIVE' },
    });
    expect(reactivated.status()).toBe(200);
    expect((await managerLogin(request, managerEmail)).status()).toBe(200);

    // A mudança de situação fica na trilha do tenant afetado, com o admin da plataforma como ator.
    const prisma = createPrisma();
    try {
      const trail = await prisma.auditLog.findMany({
        where: { tenantId, resource: 'tenant', action: 'platform.tenant.updated' },
        orderBy: { createdAt: 'asc' },
      });
      const platformUser = await prisma.user.findUniqueOrThrow({
        where: { email: E2E_PLATFORM_EMAIL },
      });
      expect(trail.map((entry) => (entry.after as { status: string }).status)).toEqual([
        'SUSPENDED',
        'ACTIVE',
      ]);
      expect(trail.every((entry) => entry.actorUserId === platformUser.id)).toBe(true);
    } finally {
      await prisma.$disconnect();
    }
  });

  test('assinatura segue a cobrança externa, e cancelada libera uma nova', async ({ request }) => {
    const headers = authHeaders(platform);
    const update = (data: Record<string, unknown>) =>
      request.patch(`/api/v1/platform/subscriptions/${subscriptionId}`, { headers, data });

    expect((await update({ status: 'ACTIVE' })).status()).toBe(200);
    const backToTrial = await update({ status: 'TRIALING' });
    expect(backToTrial.status()).toBe(409);
    expect(await code(backToTrial)).toBe('SUBSCRIPTION_INVALID_TRANSITION');
    expect((await update({ status: 'CANCELLED' })).status()).toBe(200);

    const renewed = await request.post(`/api/v1/platform/tenants/${tenantId}/subscriptions`, {
      headers,
      data: { planId, status: 'ACTIVE', currentPeriodEnd: inThirtyDays() },
    });
    expect(renewed.status()).toBe(201);
  });

  test('rotas de plataforma exigem papel global e protegem a casa da administração', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const forbidden = await request.get('/api/v1/platform/tenants', {
      headers: authHeaders(sindico),
    });
    expect(forbidden.status()).toBe(403);

    const prisma = createPrisma();
    let platformTenantId: string;
    try {
      platformTenantId = (
        await prisma.user.findUniqueOrThrow({ where: { email: E2E_PLATFORM_EMAIL } })
      ).tenantId;
    } finally {
      await prisma.$disconnect();
    }
    const headers = authHeaders(platform);
    const lockout = await request.patch(`/api/v1/platform/tenants/${platformTenantId}`, {
      headers,
      data: { status: 'SUSPENDED' },
    });
    expect(lockout.status()).toBe(403);
    expect(await code(lockout)).toBe('PLATFORM_TENANT_IMMUTABLE');

    const listed = await request.get('/api/v1/platform/tenants', {
      headers,
      params: { limit: 100 },
    });
    const ids = ((await listed.json()) as { data: TenantBody[] }).data.map((item) => item.id);
    expect(ids).toContain(tenantId);
    expect(ids).not.toContain(platformTenantId);
  });
});
