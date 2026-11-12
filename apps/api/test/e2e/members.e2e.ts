import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  createPrisma,
  E2E_EMAIL,
  E2E_PASSWORD,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from './support/fixtures';
import { uniqueCpf } from './support/cpf';
import { linkToken, mailsTo, waitForMail } from './support/mail';
import { authHeaders, login, type Session } from './support/session';

interface MemberBody {
  membershipId: string;
  email: string;
  status: string;
  roles: { id: string; name: string }[];
}

function tag(): string {
  return `${Date.now() % 1_000_000}`;
}

async function invite(
  request: APIRequestContext,
  inviter: Session,
  condominiumId: string,
  data: { fullName: string; email: string; roleId?: string },
) {
  return request.post('/api/v1/invitations', {
    headers: authHeaders(inviter, condominiumId),
    data: { ...data, cpf: uniqueCpf() },
  });
}

async function inviteAndAccept(
  request: APIRequestContext,
  inviter: Session,
  condominiumId: string,
  data: { fullName: string; email: string; roleId?: string },
): Promise<Session> {
  const created = await invite(request, inviter, condominiumId, data);
  expect(created.status()).toBe(201);
  const { token } = (await created.json()) as { token: string };
  const accepted = await request.post(`/api/v1/invitations/${token}/accept`, {
    data: { password: E2E_PASSWORD },
  });
  expect(accepted.status()).toBe(200);
  return (await accepted.json()) as Session;
}

async function memberByEmail(
  request: APIRequestContext,
  session: Session,
  condominiumId: string,
  email: string,
): Promise<MemberBody | undefined> {
  const response = await request.get('/api/v1/members', {
    headers: authHeaders(session, condominiumId),
    params: { limit: 100 },
  });
  expect(response.status()).toBe(200);
  const { data } = (await response.json()) as { data: MemberBody[] };
  return data.find((member) => member.email === email);
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Membros', () => {
  let condominiumId: string;
  let sindicoRoleId: string;
  let moradorRoleId: string;
  let gestorRoleId: string;
  let gestor: Session;
  const gestorEmail = `gestor-${tag()}@condominio.io`;

  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      sindicoRoleId = fixtures.sindicoRoleId;
      moradorRoleId = fixtures.moradorRoleId;
    } finally {
      await prisma.$disconnect();
    }

    // Papel próprio do arquivo: convida e aprova reserva, mas não administra papéis.
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const role = await request.post('/api/v1/roles', {
      headers: authHeaders(sindico, condominiumId),
      data: {
        name: `gestor-${tag()}`,
        permissionKeys: ['identity.invite', 'reservation.approve', 'space.read'],
      },
    });
    gestorRoleId = ((await role.json()) as { id: string }).id;
  });

  test('síndico convida já com papel, e o aceite concede esse papel', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    gestor = await inviteAndAccept(request, sindico, condominiumId, {
      fullName: 'Gestora Convidada',
      email: gestorEmail,
      roleId: gestorRoleId,
    });

    const member = await memberByEmail(request, sindico, condominiumId, gestorEmail);
    expect(member?.status).toBe('ACTIVE');
    expect(member?.roles.map((role) => role.id)).toEqual([gestorRoleId]);
  });

  test('quem convida sem role.manage não convida com papel nem gere membros', async ({
    request,
  }) => {
    const withRole = await invite(request, gestor, condominiumId, {
      fullName: 'Tentativa Com Papel',
      email: `com-papel-${tag()}@condominio.io`,
      roleId: sindicoRoleId,
    });
    const withoutRole = await invite(request, gestor, condominiumId, {
      fullName: 'Morador Convidado',
      email: `sem-papel-${tag()}@condominio.io`,
    });
    const members = await request.get('/api/v1/members', {
      headers: authHeaders(gestor, condominiumId),
    });

    expect(withRole.status()).toBe(403);
    expect(((await withRole.json()) as { code: string }).code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
    expect(withoutRole.status()).toBe(201);
    expect(members.status()).toBe(403);
  });

  test('síndico troca papéis, suspende e reativa, e o membro perde e recupera o acesso', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const membershipId = (await memberByEmail(request, sindico, condominiumId, gestorEmail))
      ?.membershipId as string;

    const replaced = await request.put(`/api/v1/members/${membershipId}/roles`, {
      headers,
      data: { roleIds: [moradorRoleId] },
    });
    expect(replaced.status()).toBe(200);
    expect(((await replaced.json()) as MemberBody).roles.map((role) => role.id)).toEqual([
      moradorRoleId,
    ]);

    const suspended = await request.post(`/api/v1/members/${membershipId}/suspend`, { headers });
    expect(suspended.status()).toBe(200);
    expect(((await suspended.json()) as MemberBody).status).toBe('SUSPENDED');
    const blocked = await request.get('/api/v1/communications', {
      headers: authHeaders(gestor, condominiumId),
    });
    expect(blocked.status()).toBe(403);
    expect(((await blocked.json()) as { code: string }).code).toBe('MEMBERSHIP_REQUIRED');

    const reactivated = await request.post(`/api/v1/members/${membershipId}/reactivate`, {
      headers,
    });
    expect(reactivated.status()).toBe(200);
    const back = await request.get('/api/v1/communications', {
      headers: authHeaders(gestor, condominiumId),
    });
    expect(back.status()).toBe(200);

    const trail = await request.get('/api/v1/audit-logs', {
      headers,
      params: { resourceId: membershipId, limit: 100 },
    });
    const actions = ((await trail.json()) as { data: { action: string }[] }).data.map(
      (entry) => entry.action,
    );
    expect(actions).toEqual([
      'identity.membership.reactivated',
      'identity.membership.suspended',
      'identity.membership.roles-changed',
    ]);
  });

  test('o único administrador não se rebaixa nem se suspende (RN-065)', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const own = await memberByEmail(request, sindico, condominiumId, E2E_SINDICO_EMAIL);

    const demoted = await request.put(`/api/v1/members/${own?.membershipId}/roles`, {
      headers,
      data: { roleIds: [moradorRoleId] },
    });
    const suspended = await request.post(`/api/v1/members/${own?.membershipId}/suspend`, {
      headers,
    });

    expect(demoted.status()).toBe(409);
    expect(((await demoted.json()) as { code: string }).code).toBe(
      'ADMINISTRATIVE_CAPACITY_REQUIRED',
    );
    expect(suspended.status()).toBe(409);
    const still = await memberByEmail(request, sindico, condominiumId, E2E_SINDICO_EMAIL);
    expect(still?.status).toBe('ACTIVE');
    expect(still?.roles.map((role) => role.id)).toContain(sindicoRoleId);
  });

  test('o administrador manda o link de nova senha, e o membro troca a senha por ele', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const member = await memberByEmail(request, sindico, condominiumId, gestorEmail);
    const before = (await mailsTo(gestorEmail)).length;

    const sent = await request.post(`/api/v1/members/${member?.membershipId}/password-reset`, {
      headers,
    });

    expect(sent.status()).toBe(200);
    expect(await sent.json()).toEqual({ delivery: 'SENT' });
    const token = linkToken(await waitForMail(gestorEmail, before + 1), 'redefinir-senha');
    const confirmed = await request.post('/api/v1/auth/password-reset/confirm', {
      data: { token, password: 'senha-senha-do-gestor' },
    });
    expect(confirmed.status()).toBe(200);
    const relogin = await request.post('/api/v1/auth/login', {
      data: { email: gestorEmail, password: 'senha-senha-do-gestor' },
    });
    expect(relogin.status()).toBe(200);

    const trail = await request.get('/api/v1/audit-logs', {
      headers,
      params: { resourceId: member?.membershipId ?? '', limit: 100 },
    });
    const actions = ((await trail.json()) as { data: { action: string }[] }).data.map(
      (entry) => entry.action,
    );
    expect(actions).toContain('identity.membership.password-reset-sent');

    const morador = await login(request, E2E_EMAIL);
    const forbidden = await request.post(`/api/v1/members/${member?.membershipId}/password-reset`, {
      headers: authHeaders(morador, condominiumId),
    });
    expect(forbidden.status()).toBe(403);
  });

  test('membro desconhecido responde 404 e morador não gere membros', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const morador = await login(request, E2E_EMAIL);

    const unknown = await request.put(
      '/api/v1/members/00000000-0000-4000-8000-000000000000/roles',
      { headers: authHeaders(sindico, condominiumId), data: { roleIds: [moradorRoleId] } },
    );
    const forbidden = await request.get('/api/v1/members', {
      headers: authHeaders(morador, condominiumId),
    });

    expect(unknown.status()).toBe(404);
    expect(((await unknown.json()) as { code: string }).code).toBe('MEMBER_NOT_FOUND');
    expect(forbidden.status()).toBe(403);
  });
});
