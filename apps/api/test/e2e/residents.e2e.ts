import { expect, test, type APIRequestContext } from '@playwright/test';
import {
  createPrisma,
  E2E_EMAIL,
  E2E_OTHER_TENANT_EMAIL,
  E2E_REQUESTER_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from './support/fixtures';
import { authHeaders, login, type Session } from './support/session';

interface LinkBody {
  id: string;
  personId: string;
  unitId: string;
  relationType: string;
  startDate: string;
  endDate?: string;
}

interface ResidentBody {
  personUnitId: string;
  personId: string;
  fullName: string;
  unitId: string;
  unitIdentifier: string;
  relationType: string;
  endDate?: string;
}

interface Paginated<T> {
  data: T[];
  meta: { page: number; limit: number; total: number };
}

interface RequestBody {
  id: string;
  status: string;
  payload: { fullName?: string; phone?: string };
  requestedByUserId: string;
}

interface ErrorBody {
  code: string;
}

async function createUnit(
  request: APIRequestContext,
  session: Session,
  condominiumId: string,
  blockId: string,
  identifier: string,
): Promise<string> {
  const response = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
    headers: authHeaders(session),
    data: { identifier, blockId },
  });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { id: string }).id;
}

function tag(): string {
  return `R${Date.now() % 1_000_000}`;
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Moradores, vínculos e pedidos', () => {
  let condominiumId: string;
  let blockId: string;
  let moradorPersonId: string;

  test.beforeAll(async () => {
    const prisma = createPrisma();
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      blockId = fixtures.blockId;
      moradorPersonId = fixtures.personId;
    } finally {
      await prisma.$disconnect();
    }
  });

  test('síndico cadastra morador, encerra o vínculo e o histórico continua consultável', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const unitId = await createUnit(request, sindico, condominiumId, blockId, `${tag()}-A`);

    const created = await request.post('/api/v1/residents', {
      headers,
      data: { fullName: 'Morador Cadastrado', unitId, relationType: 'RESIDENT' },
    });
    expect(created.status()).toBe(201);
    const link = (await created.json()) as LinkBody;
    expect(link.startDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(link.endDate).toBeUndefined();

    const listed = await request.get('/api/v1/residents', { headers, params: { unitId } });
    const page = (await listed.json()) as Paginated<ResidentBody>;
    expect(page.data.map((row) => row.personUnitId)).toEqual([link.id]);
    expect(page.data[0].fullName).toBe('Morador Cadastrado');

    const ended = await request.post(`/api/v1/residents/${link.personId}/unlink-unit`, {
      headers,
      data: { unitId },
    });
    expect(ended.status()).toBe(201);
    expect(((await ended.json()) as LinkBody).endDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    const active = await request.get('/api/v1/residents', { headers, params: { unitId } });
    expect(((await active.json()) as Paginated<ResidentBody>).meta.total).toBe(0);

    const history = await request.get('/api/v1/residents', {
      headers,
      params: { unitId, includeEnded: true },
    });
    const historyPage = (await history.json()) as Paginated<ResidentBody>;
    expect(historyPage.data.map((row) => row.personUnitId)).toEqual([link.id]);
    expect(historyPage.data[0].endDate).toBeDefined();

    const again = await request.post(`/api/v1/residents/${link.personId}/unlink-unit`, {
      headers,
      data: { unitId },
    });
    expect(again.status()).toBe(404);
    expect(((await again.json()) as ErrorBody).code).toBe('PERSON_UNIT_NOT_FOUND');
  });

  test('mesma pessoa não ocupa duas unidades, mas pode ser proprietária de outra (RN-008)', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const first = await createUnit(request, sindico, condominiumId, blockId, `${tag()}-B1`);
    const second = await createUnit(request, sindico, condominiumId, blockId, `${tag()}-B2`);

    const resident = await request.post('/api/v1/residents', {
      headers,
      data: {
        fullName: 'Pessoa Com CPF',
        unitId: first,
        relationType: 'RESIDENT',
        cpf: '52998224725',
      },
    });
    expect(resident.status()).toBe(201);
    const personId = ((await resident.json()) as LinkBody).personId;

    const secondOccupancy = await request.post('/api/v1/residents', {
      headers,
      data: {
        fullName: 'Pessoa Com CPF',
        unitId: second,
        relationType: 'TENANT',
        cpf: '529.982.247-25',
      },
    });
    expect(secondOccupancy.status()).toBe(409);
    expect(((await secondOccupancy.json()) as ErrorBody).code).toBe('PERSON_UNIT_CONFLICT');

    const ownership = await request.post(`/api/v1/residents/${personId}/link-unit`, {
      headers,
      data: { unitId: second, relationType: 'OWNER' },
    });
    expect(ownership.status()).toBe(201);
    expect(((await ownership.json()) as LinkBody).personId).toBe(personId);
  });

  test('morador vê só os moradores das próprias unidades e não cadastra ninguém', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const sindicoHeaders = authHeaders(sindico, condominiumId);
    const ownUnit = await createUnit(request, sindico, condominiumId, blockId, `${tag()}-C1`);
    const otherUnit = await createUnit(request, sindico, condominiumId, blockId, `${tag()}-C2`);

    const linked = await request.post(`/api/v1/residents/${moradorPersonId}/link-unit`, {
      headers: sindicoHeaders,
      data: { unitId: ownUnit, relationType: 'OWNER' },
    });
    expect(linked.status()).toBe(201);
    await request.post('/api/v1/residents', {
      headers: sindicoHeaders,
      data: { fullName: 'Vizinho de Outra Unidade', unitId: otherUnit, relationType: 'RESIDENT' },
    });

    const morador = await login(request, E2E_EMAIL);
    const headers = authHeaders(morador, condominiumId);
    const listed = await request.get('/api/v1/residents', { headers, params: { limit: 100 } });
    expect(listed.status()).toBe(200);
    const units = ((await listed.json()) as Paginated<ResidentBody>).data.map((row) => row.unitId);
    expect(units).toContain(ownUnit);
    expect(units).not.toContain(otherUnit);

    const forbiddenFilter = await request.get('/api/v1/residents', {
      headers,
      params: { unitId: otherUnit },
    });
    expect(((await forbiddenFilter.json()) as Paginated<ResidentBody>).meta.total).toBe(0);

    const create = await request.post('/api/v1/residents', {
      headers,
      data: { fullName: 'Não Deveria', unitId: ownUnit, relationType: 'DEPENDENT' },
    });
    expect(create.status()).toBe(403);
  });

  test('pedido de alteração: morador abre, síndico aprova e a mudança é aplicada', async ({
    request,
  }) => {
    const requester = await login(request, E2E_REQUESTER_EMAIL);
    const headers = authHeaders(requester, condominiumId);
    const newName = `Solicitante ${tag()}`;

    const opened = await request.post('/api/v1/requests', {
      headers,
      data: { type: 'RESIDENT_UPDATE', payload: { fullName: newName, phone: '(11) 91234-5678' } },
    });
    expect(opened.status()).toBe(201);
    const created = (await opened.json()) as RequestBody;
    expect(created.status).toBe('PENDING');
    expect(created.payload.phone).toBe('+5511912345678');

    const cannotReview = await request.post(`/api/v1/requests/${created.id}/approve`, { headers });
    expect(cannotReview.status()).toBe(403);

    const morador = await login(request, E2E_EMAIL);
    const othersView = await request.get('/api/v1/requests', {
      headers: authHeaders(morador, condominiumId),
    });
    const othersIds = ((await othersView.json()) as Paginated<RequestBody>).data.map((r) => r.id);
    expect(othersIds).not.toContain(created.id);

    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const sindicoHeaders = authHeaders(sindico, condominiumId);
    const pending = await request.get('/api/v1/requests', {
      headers: sindicoHeaders,
      params: { status: 'PENDING' },
    });
    const pendingIds = ((await pending.json()) as Paginated<RequestBody>).data.map((r) => r.id);
    expect(pendingIds).toContain(created.id);

    const approved = await request.post(`/api/v1/requests/${created.id}/approve`, {
      headers: sindicoHeaders,
    });
    expect(approved.status()).toBe(200);
    expect(((await approved.json()) as RequestBody).status).toBe('APPROVED');

    const me = await request.get('/api/v1/me', { headers: authHeaders(requester) });
    const profile = (await me.json()) as { person: { fullName: string; phone?: string } };
    expect(profile.person.fullName).toBe(newName);
    expect(profile.person.phone).toBe('+5511912345678');

    const twice = await request.post(`/api/v1/requests/${created.id}/reject`, {
      headers: sindicoHeaders,
    });
    expect(twice.status()).toBe(409);
    expect(((await twice.json()) as ErrorBody).code).toBe('REQUEST_ALREADY_REVIEWED');
  });

  test('pedido sem alteração é recusado na abertura', async ({ request }) => {
    const requester = await login(request, E2E_REQUESTER_EMAIL);

    const response = await request.post('/api/v1/requests', {
      headers: authHeaders(requester, condominiumId),
      data: { type: 'RESIDENT_UPDATE', payload: {} },
    });

    expect(response.status()).toBe(400);
    expect(((await response.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
  });

  test('usuário de outro tenant não lê moradores nem pedidos do condomínio', async ({
    request,
  }) => {
    const outsider = await login(request, E2E_OTHER_TENANT_EMAIL);
    const headers = authHeaders(outsider, condominiumId);

    expect((await request.get('/api/v1/residents', { headers })).status()).toBe(403);
    expect((await request.get('/api/v1/requests', { headers })).status()).toBe(403);
  });
});
