import { expect, test } from '@playwright/test';
import { SYSTEM_ROLES } from '../../src/modules/identity/domain/permissions';
import {
  createPrisma,
  E2E_ADDRESS,
  E2E_EMAIL,
  E2E_OTHER_TENANT_EMAIL,
  E2E_PLATFORM_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from './support/fixtures';
import { authHeaders, login } from './support/session';

interface CondominiumBody {
  id: string;
  tenantId: string;
  name: string;
  document: string;
  status: string;
  address: { city: string; state: string; zipCode: string };
}

interface BlockBody {
  id: string;
  name: string;
}

interface UnitBody {
  id: string;
  identifier: string;
  blockId?: string;
  status: string;
}

interface PaginatedUnits {
  data: UnitBody[];
  meta: { page: number; limit: number; total: number };
}

interface ErrorBody {
  code: string;
  message: string;
}

const VALID_DOCUMENT = '11.444.777/0001-61';

function condominiumPayload(tenantId: string, document = VALID_DOCUMENT) {
  return {
    tenantId,
    name: 'Residencial Criado no E2E',
    legalName: 'Residencial Criado no E2E LTDA',
    document,
    address: E2E_ADDRESS,
  };
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Condomínio, blocos e unidades', () => {
  let tenantId: string;
  let condominiumId: string;
  let personId: string;
  let blockId: string;
  let otherCondominiumId: string;

  test.beforeAll(async () => {
    const prisma = createPrisma();
    try {
      const fixtures = await loadAuthFixtures(prisma);
      tenantId = fixtures.tenantId;
      condominiumId = fixtures.condominiumId;
      personId = fixtures.personId;
      blockId = fixtures.blockId;
      otherCondominiumId = fixtures.otherCondominiumId;
    } finally {
      await prisma.$disconnect();
    }
  });

  test('admin de plataforma cria condomínio já com os papéis padrão', async ({ request }) => {
    const platform = await login(request, E2E_PLATFORM_EMAIL);

    const response = await request.post('/api/v1/condominiums', {
      headers: authHeaders(platform),
      data: condominiumPayload(tenantId),
    });

    expect(response.status()).toBe(201);
    const created = (await response.json()) as CondominiumBody;
    expect(created.document).toBe(VALID_DOCUMENT);
    expect(created.status).toBe('ACTIVE');
    expect(created.address.zipCode).toBe('01311000');

    const prisma = createPrisma();
    try {
      const roles = await prisma.role.findMany({ where: { condominiumId: created.id } });
      expect(roles.map((role) => role.name).sort()).toEqual(
        [SYSTEM_ROLES.administrador, SYSTEM_ROLES.morador, SYSTEM_ROLES.sindico].sort(),
      );
      expect(roles.every((role) => role.isSystemDefault)).toBe(true);
    } finally {
      await prisma.$disconnect();
    }

    const repeated = await request.post('/api/v1/condominiums', {
      headers: authHeaders(platform),
      data: condominiumPayload(tenantId),
    });
    expect(repeated.status()).toBe(409);
    expect(((await repeated.json()) as ErrorBody).code).toBe('CONDOMINIUM_DOCUMENT_TAKEN');
  });

  test('CNPJ inválido é recusado antes de qualquer escrita', async ({ request }) => {
    const platform = await login(request, E2E_PLATFORM_EMAIL);

    const response = await request.post('/api/v1/condominiums', {
      headers: authHeaders(platform),
      data: condominiumPayload(tenantId, '11444777000162'),
    });

    expect(response.status()).toBe(400);
    expect(((await response.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');
  });

  test('síndico do condomínio não cria condomínio', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.post('/api/v1/condominiums', {
      headers: authHeaders(sindico),
      data: condominiumPayload(tenantId, '11222333000181'),
    });

    expect(response.status()).toBe(403);
  });

  test('membro lê o condomínio pelo path e não alcança o de outro tenant', async ({ request }) => {
    const morador = await login(request, E2E_EMAIL);

    const own = await request.get(`/api/v1/condominiums/${condominiumId}`, {
      headers: authHeaders(morador),
    });
    expect(own.status()).toBe(200);
    const body = (await own.json()) as CondominiumBody;
    expect(body.id).toBe(condominiumId);
    expect(body.address.city).toBe('São Paulo');

    const foreign = await request.get(`/api/v1/condominiums/${otherCondominiumId}`, {
      headers: authHeaders(morador),
    });
    expect(foreign.status()).toBe(403);
    expect(((await foreign.json()) as ErrorBody).code).toBe('MEMBERSHIP_REQUIRED');
  });

  test('header divergente do condomínio do path é recusado', async ({ request }) => {
    const morador = await login(request, E2E_EMAIL);

    const response = await request.get(`/api/v1/condominiums/${condominiumId}`, {
      headers: authHeaders(morador, otherCondominiumId),
    });

    expect(response.status()).toBe(400);
    expect(((await response.json()) as ErrorBody).code).toBe('CONDOMINIUM_CONTEXT_MISMATCH');
  });

  test('síndico cria blocos e unidades, morador apenas lê', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico);
    const suffix = Date.now();

    const blockResponse = await request.post(`/api/v1/condominiums/${condominiumId}/blocks`, {
      headers,
      data: { name: `Torre ${suffix}` },
    });
    expect(blockResponse.status()).toBe(201);
    const block = (await blockResponse.json()) as BlockBody;

    const repeatedBlock = await request.post(`/api/v1/condominiums/${condominiumId}/blocks`, {
      headers,
      data: { name: `Torre ${suffix}` },
    });
    expect(repeatedBlock.status()).toBe(409);
    expect(((await repeatedBlock.json()) as ErrorBody).code).toBe('BLOCK_NAME_TAKEN');

    const unitResponse = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers,
      data: { identifier: `${suffix}-101`, blockId: block.id },
    });
    expect(unitResponse.status()).toBe(201);
    const unit = (await unitResponse.json()) as UnitBody;
    expect(unit.blockId).toBe(block.id);
    expect(unit.status).toBe('ACTIVE');

    const repeatedUnit = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers,
      data: { identifier: `${suffix}-101`, blockId: block.id },
    });
    expect(repeatedUnit.status()).toBe(409);
    expect(((await repeatedUnit.json()) as ErrorBody).code).toBe('UNIT_IDENTIFIER_TAKEN');

    const morador = await login(request, E2E_EMAIL);
    const listed = await request.get(`/api/v1/condominiums/${condominiumId}/units`, {
      headers: authHeaders(morador),
      params: { blockId: block.id },
    });
    expect(listed.status()).toBe(200);
    const page = (await listed.json()) as PaginatedUnits;
    expect(page.data.map((item) => item.id)).toEqual([unit.id]);
    expect(page.meta).toEqual({ page: 1, limit: 20, total: 1 });

    const blocked = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers: authHeaders(morador),
      data: { identifier: `${suffix}-999` },
    });
    expect(blocked.status()).toBe(403);
  });

  test('com bloco no condomínio, unidade sem bloco é recusada, e o lote cria a grade', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico);
    const suffix = Date.now() % 1_000_000;

    const withoutBlock = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers,
      data: { identifier: `SB${suffix}` },
    });
    expect(withoutBlock.status()).toBe(422);
    expect(((await withoutBlock.json()) as ErrorBody).code).toBe('UNIT_BLOCK_REQUIRED');

    const towerResponse = await request.post(`/api/v1/condominiums/${condominiumId}/blocks`, {
      headers,
      data: { name: `Grade ${suffix}` },
    });
    const tower = (await towerResponse.json()) as BlockBody & { adoptedUnits: number };
    expect(tower.adoptedUnits).toBe(0);

    const identifiers = [`${suffix}1`, `${suffix}2`];
    const bulk = await request.post(`/api/v1/condominiums/${condominiumId}/units/bulk`, {
      headers,
      data: { identifiers, blockIds: [blockId, tower.id] },
    });
    expect(bulk.status()).toBe(201);
    const created = (await bulk.json()) as { created: UnitBody[]; skipped: unknown[] };
    expect(created.created).toHaveLength(4);
    expect(created.skipped).toEqual([]);

    const again = await request.post(`/api/v1/condominiums/${condominiumId}/units/bulk`, {
      headers,
      data: { identifiers: [...identifiers, `${suffix}3`], blockIds: [tower.id] },
    });
    const repeated = (await again.json()) as { created: UnitBody[]; skipped: unknown[] };
    expect(repeated.created.map((unit) => unit.identifier)).toEqual([`${suffix}3`]);
    expect(repeated.skipped).toHaveLength(2);

    const moved = await request.patch(
      `/api/v1/condominiums/${condominiumId}/units/${repeated.created[0].id}`,
      { headers, data: { blockId } },
    );
    expect(moved.status()).toBe(200);
    expect(((await moved.json()) as UnitBody).blockId).toBe(blockId);
    const taken = await request.patch(
      `/api/v1/condominiums/${condominiumId}/units/${created.created[0].id}`,
      { headers, data: { blockId: tower.id } },
    );
    expect(taken.status()).toBe(409);
    expect(((await taken.json()) as ErrorBody).code).toBe('UNIT_IDENTIFIER_TAKEN');

    const morador = await login(request, E2E_EMAIL);
    const forbidden = await request.post(`/api/v1/condominiums/${condominiumId}/units/bulk`, {
      headers: authHeaders(morador),
      data: { identifiers: ['X1'], blockIds: [blockId] },
    });
    expect(forbidden.status()).toBe(403);
  });

  test('apaga a unidade criada por engano e mantém a que tem morador, com o motivo', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico);
    const suffix = Date.now() % 1_000_000;
    const bulk = await request.post(`/api/v1/condominiums/${condominiumId}/units/bulk`, {
      headers,
      data: { identifiers: [`X${suffix}1`, `X${suffix}2`], blockIds: [blockId] },
    });
    const [mistake, occupied] = ((await bulk.json()) as { created: UnitBody[] }).created;
    const linked = await request.post(`/api/v1/residents/${personId}/link-unit`, {
      headers: authHeaders(sindico, condominiumId),
      data: { unitId: occupied.id, relationType: 'OWNER' },
    });
    expect(linked.status()).toBe(201);

    const morador = await login(request, E2E_EMAIL);
    const forbidden = await request.post(`/api/v1/condominiums/${condominiumId}/units/delete`, {
      headers: authHeaders(morador),
      data: { unitIds: [mistake.id] },
    });
    expect(forbidden.status()).toBe(403);

    const response = await request.post(`/api/v1/condominiums/${condominiumId}/units/delete`, {
      headers,
      data: { unitIds: [mistake.id, occupied.id] },
    });
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({
      deleted: [mistake.id],
      kept: [
        {
          unitId: occupied.id,
          identifier: occupied.identifier,
          blockId,
          reasons: ['RESIDENTS'],
        },
      ],
    });

    const single = await request.delete(
      `/api/v1/condominiums/${condominiumId}/units/${occupied.id}`,
      { headers },
    );
    expect(single.status()).toBe(409);
    expect(((await single.json()) as ErrorBody).code).toBe('UNIT_IN_USE');
    const gone = await request.delete(`/api/v1/condominiums/${condominiumId}/units/${mistake.id}`, {
      headers,
    });
    expect(gone.status()).toBe(404);

    const trail = await request.get('/api/v1/audit-logs', {
      headers: authHeaders(sindico, condominiumId),
      params: { resourceId: mistake.id },
    });
    const actions = ((await trail.json()) as { data: { action: string }[] }).data.map(
      (entry) => entry.action,
    );
    expect(actions).toEqual(['condominium.unit.deleted']);
  });

  test('bloco de outro condomínio não pode receber unidade', async ({ request }) => {
    const prisma = createPrisma();
    let foreignBlockId: string;
    try {
      const block = await prisma.block.create({
        data: { condominiumId: otherCondominiumId, name: `Torre Externa ${Date.now()}` },
      });
      foreignBlockId = block.id;
    } finally {
      await prisma.$disconnect();
    }
    const sindico = await login(request, E2E_SINDICO_EMAIL);

    const response = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers: authHeaders(sindico),
      data: { identifier: `EX-${Date.now() % 100000}`, blockId: foreignBlockId },
    });

    expect(response.status()).toBe(404);
    expect(((await response.json()) as ErrorBody).code).toBe('BLOCK_NOT_FOUND');
  });

  test('listagem pagina, ordena e recusa campo de ordenação fora da lista', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico);
    const prefix = `P${Date.now()}`;
    for (const suffix of ['3', '1', '2']) {
      const created = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
        headers,
        data: { identifier: `${prefix}-${suffix}`, blockId },
      });
      expect(created.status()).toBe(201);
    }

    const firstPage = await request.get(`/api/v1/condominiums/${condominiumId}/units`, {
      headers,
      params: { limit: 2, sort: 'identifier:asc' },
    });
    const page = (await firstPage.json()) as PaginatedUnits;
    expect(page.data).toHaveLength(2);
    expect(page.meta.limit).toBe(2);
    expect(page.meta.total).toBeGreaterThanOrEqual(3);

    const descending = await request.get(`/api/v1/condominiums/${condominiumId}/units`, {
      headers,
      params: { limit: 100, sort: 'identifier:desc' },
    });
    const ordered = (await descending.json()) as PaginatedUnits;
    const identifiers = ordered.data.map((unit) => unit.identifier);
    expect([...identifiers].sort().reverse()).toEqual(identifiers);

    const invalidSort = await request.get(`/api/v1/condominiums/${condominiumId}/units`, {
      headers,
      params: { sort: 'passwordHash:asc' },
    });
    expect(invalidSort.status()).toBe(400);
    expect(((await invalidSort.json()) as ErrorBody).code).toBe('VALIDATION_ERROR');

    const invalidLimit = await request.get(`/api/v1/condominiums/${condominiumId}/units`, {
      headers,
      params: { limit: 1000 },
    });
    expect(invalidLimit.status()).toBe(400);
  });

  test('usuário de outro tenant não lê unidades do condomínio', async ({ request }) => {
    const outsider = await login(request, E2E_OTHER_TENANT_EMAIL);

    const response = await request.get(`/api/v1/condominiums/${condominiumId}/units`, {
      headers: authHeaders(outsider),
    });

    expect(response.status()).toBe(403);
  });
});
