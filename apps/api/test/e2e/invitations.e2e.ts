import { expect, test } from '@playwright/test';
import { createPrisma, E2E_EMAIL, E2E_SINDICO_EMAIL, loadAuthFixtures } from './support/fixtures';
import { authHeaders, login } from './support/session';
import { uniqueCpf } from './support/cpf';

interface InvitationBody {
  id: string;
  personId: string;
  channel: string;
  destination: string;
  status: string;
  context: string;
  expiresAt: string;
  token?: string;
}

interface SessionBody {
  accessToken: string;
  refreshToken: string;
}

interface MeBody {
  email: string;
  status: string;
  memberships: { condominiumId: string; status: string; roleIds: string[] }[];
}

interface ErrorBody {
  code: string;
  message: string;
}

const NEW_PASSWORD = 'senha-do-convidado-1';

function guestEmail(label: string): string {
  return `convidado-${label}-${Date.now()}@condominio.io`;
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Convite e primeiro acesso', () => {
  let condominiumId: string;
  let moradorRoleId: string;

  test.beforeAll(async () => {
    const prisma = createPrisma();
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      moradorRoleId = fixtures.moradorRoleId;
    } finally {
      await prisma.$disconnect();
    }
  });

  test('síndico convida, convidado define senha e entra como morador', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const email = guestEmail('fluxo');

    const created = await request.post('/api/v1/invitations', {
      headers,
      data: { fullName: 'Convidado E2E', email, cpf: '390.533.447-05' },
    });
    expect(created.status()).toBe(201);
    const invitation = (await created.json()) as InvitationBody;
    expect(invitation.status).toBe('PENDING');
    expect(invitation.destination).toBe(email);
    expect(invitation.token).toBeTruthy();

    const list = await request.get('/api/v1/invitations', { headers });
    expect(list.status()).toBe(200);
    const pending = (await list.json()) as InvitationBody[];
    expect(pending.map((item) => item.id)).toContain(invitation.id);
    // O token só volta na criação: a listagem não permite sequestrar um convite pendente.
    expect(pending.every((item) => item.token === undefined)).toBe(true);

    const accepted = await request.post(`/api/v1/invitations/${invitation.token}/accept`, {
      data: { password: NEW_PASSWORD },
    });
    expect(accepted.status()).toBe(200);
    const session = (await accepted.json()) as SessionBody;
    expect(session.accessToken).toBeTruthy();

    const me = await request.get('/api/v1/me', { headers: authHeaders(session) });
    expect(me.status()).toBe(200);
    const profile = (await me.json()) as MeBody;
    expect(profile.email).toBe(email);
    expect(profile.status).toBe('ACTIVE');
    expect(profile.memberships).toHaveLength(1);
    expect(profile.memberships[0]).toMatchObject({
      condominiumId,
      status: 'ACTIVE',
      roleIds: [moradorRoleId],
      roles: [{ id: moradorRoleId, name: 'morador' }],
    });

    const reuse = await request.post(`/api/v1/invitations/${invitation.token}/accept`, {
      data: { password: NEW_PASSWORD },
    });
    expect(reuse.status()).toBe(400);
    expect(((await reuse.json()) as ErrorBody).code).toBe('INVITATION_INVALID');

    const relogin = await request.post('/api/v1/auth/login', {
      data: { email, password: NEW_PASSWORD },
    });
    expect(relogin.status()).toBe(200);

    const afterAccept = await request.get('/api/v1/invitations', { headers });
    const stillPending = (await afterAccept.json()) as InvitationBody[];
    expect(stillPending.map((item) => item.id)).not.toContain(invitation.id);
  });

  test('morador sem permissão não convida', async ({ request }) => {
    const morador = await login(request, E2E_EMAIL);

    const response = await request.post('/api/v1/invitations', {
      headers: authHeaders(morador, condominiumId),
      data: { fullName: 'Não Deveria', email: guestEmail('sem-permissao'), cpf: uniqueCpf() },
    });

    expect(response.status()).toBe(403);
  });

  test('convite exige contexto de condomínio', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.post('/api/v1/invitations', {
      headers: authHeaders(sindico),
      data: { fullName: 'Sem Contexto', email: guestEmail('sem-contexto'), cpf: uniqueCpf() },
    });

    expect(response.status()).toBe(400);
  });

  test('email já ativo na plataforma responde conflito', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.post('/api/v1/invitations', {
      headers: authHeaders(sindico, condominiumId),
      data: { fullName: 'Morador Repetido', email: E2E_EMAIL, cpf: uniqueCpf() },
    });

    expect(response.status()).toBe(409);
    expect(((await response.json()) as ErrorBody).code).toBe('EMAIL_ALREADY_REGISTERED');
  });

  test('token desconhecido não revela nada além de convite inválido', async ({ request }) => {
    const response = await request.post('/api/v1/invitations/token-que-nao-existe/accept', {
      data: { password: NEW_PASSWORD },
    });

    expect(response.status()).toBe(400);
    const body = (await response.json()) as ErrorBody;
    expect(body.code).toBe('INVITATION_INVALID');
    expect(body.message).not.toContain('token-que-nao-existe');
  });

  test('senha curta é recusada na validação de entrada', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const created = await request.post('/api/v1/invitations', {
      headers: authHeaders(sindico, condominiumId),
      data: { fullName: 'Convidado Senha', email: guestEmail('senha'), cpf: uniqueCpf() },
    });
    const invitation = (await created.json()) as InvitationBody;

    const response = await request.post(`/api/v1/invitations/${invitation.token}/accept`, {
      data: { password: 'curta' },
    });

    expect(response.status()).toBe(400);
    expect(((await response.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
  });

  test('convite vencido responde expirado e sai da lista de pendentes', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const created = await request.post('/api/v1/invitations', {
      headers,
      data: { fullName: 'Convidado Expirado', email: guestEmail('expirado'), cpf: uniqueCpf() },
    });
    const invitation = (await created.json()) as InvitationBody;

    const prisma = createPrisma();
    try {
      await prisma.invitation.update({
        where: { id: invitation.id },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
    } finally {
      await prisma.$disconnect();
    }

    const response = await request.post(`/api/v1/invitations/${invitation.token}/accept`, {
      data: { password: NEW_PASSWORD },
    });

    expect(response.status()).toBe(400);
    expect(((await response.json()) as ErrorBody).code).toBe('INVITATION_EXPIRED');

    const list = await request.get('/api/v1/invitations', { headers });
    const pending = (await list.json()) as InvitationBody[];
    expect(pending.map((item) => item.id)).not.toContain(invitation.id);
  });
});
