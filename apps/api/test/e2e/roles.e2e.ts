import { expect, test } from '@playwright/test';
import { createPrisma, E2E_EMAIL, E2E_SINDICO_EMAIL, loadAuthFixtures } from './support/fixtures';
import { authHeaders, login } from './support/session';

interface RoleBody {
  id: string;
  name: string;
  isSystemDefault: boolean;
  permissionKeys: string[];
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Papéis e permissões', () => {
  let condominiumId: string;
  let otherCondominiumId: string;
  let systemRoleId: string;
  let moradorRoleId: string;

  test.beforeAll(async () => {
    const prisma = createPrisma();
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      otherCondominiumId = fixtures.otherCondominiumId;
      systemRoleId = fixtures.systemRoleId;
      moradorRoleId = fixtures.moradorRoleId;
    } finally {
      await prisma.$disconnect();
    }
  });

  test('síndico lista, cria e altera papéis do condomínio', async ({ request }) => {
    const session = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(session, condominiumId);

    const list = await request.get('/api/v1/roles', { headers });
    expect(list.status()).toBe(200);
    const roles = (await list.json()) as RoleBody[];
    expect(roles.map((role) => role.name)).toContain('sindico');

    const created = await request.post('/api/v1/roles', {
      headers,
      data: { name: 'zelador', permissionKeys: ['space.read', 'reservation.read'] },
    });
    expect(created.status()).toBe(201);
    const role = (await created.json()) as RoleBody;
    expect(role.permissionKeys).toEqual(expect.arrayContaining(['space.read', 'reservation.read']));

    const updated = await request.patch(`/api/v1/roles/${role.id}/permissions`, {
      headers,
      data: { permissionKeys: ['reservation.approve'] },
    });
    expect(updated.status()).toBe(200);
    expect(((await updated.json()) as RoleBody).permissionKeys).toEqual(['reservation.approve']);
  });

  test('morador sem role.manage não acessa a administração de papéis', async ({ request }) => {
    const session = await login(request, E2E_EMAIL);
    const headers = authHeaders(session, condominiumId);

    const list = await request.get('/api/v1/roles', { headers });
    const created = await request.post('/api/v1/roles', {
      headers,
      data: { name: 'invasor', permissionKeys: ['space.read'] },
    });

    expect(list.status()).toBe(403);
    expect(created.status()).toBe(403);
    expect(await created.json()).toMatchObject({ code: 'FORBIDDEN' });
  });

  test('exige o header do condomínio', async ({ request }) => {
    const session = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.get('/api/v1/roles', { headers: authHeaders(session) });

    expect(response.status()).toBe(400);
    expect(await response.json()).toMatchObject({ code: 'CONDOMINIUM_CONTEXT_MISSING' });
  });

  test('recusa condomínio de outro tenant', async ({ request }) => {
    const session = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.get('/api/v1/roles', {
      headers: authHeaders(session, otherCondominiumId),
    });

    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'MEMBERSHIP_REQUIRED' });
  });

  test('recusa alterar papel padrão do sistema', async ({ request }) => {
    const session = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.patch(`/api/v1/roles/${systemRoleId}/permissions`, {
      headers: authHeaders(session, condominiumId),
      data: { permissionKeys: ['space.read'] },
    });

    expect(response.status()).toBe(403);
    expect(await response.json()).toMatchObject({ code: 'SYSTEM_ROLE_IMMUTABLE' });
  });

  test('recusa nome repetido e permissão de plataforma', async ({ request }) => {
    const session = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(session, condominiumId);

    const duplicated = await request.post('/api/v1/roles', {
      headers,
      data: { name: 'morador', permissionKeys: ['space.read'] },
    });
    const platform = await request.post('/api/v1/roles', {
      headers,
      data: { name: 'super', permissionKeys: ['platform.tenant.manage'] },
    });

    expect(duplicated.status()).toBe(409);
    expect(await duplicated.json()).toMatchObject({ code: 'ROLE_NAME_TAKEN' });
    expect(platform.status()).toBe(400);
    expect(moradorRoleId).toBeTruthy();
  });
});
