import { expect, test } from '@playwright/test';
import {
  createPrisma,
  E2E_EMAIL,
  E2E_REQUESTER_EMAIL,
  E2E_SINDICO_EMAIL,
  loadAuthFixtures,
} from './support/fixtures';
import { authHeaders, login } from './support/session';

interface CommunicationBody {
  id: string;
  title: string;
  status: 'DRAFT' | 'PUBLISHED';
  audiences: { scope: string; targetId?: string }[];
}

interface ErrorBody {
  code: string;
}

function tag(): string {
  return `${Date.now() % 1_000_000}`;
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Comunicados', () => {
  let condominiumId: string;
  let blockId: string;
  let otherCondominiumId: string;
  let moradorUnitId: string;

  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let moradorPersonId: string;
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      blockId = fixtures.blockId;
      otherCondominiumId = fixtures.otherCondominiumId;
      moradorPersonId = fixtures.personId;
    } finally {
      await prisma.$disconnect();
    }

    // O morador recebe pela unidade; o solicitante é membro sem unidade.
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const unit = await request.post(`/api/v1/condominiums/${condominiumId}/units`, {
      headers: authHeaders(sindico),
      data: { identifier: `CM${tag()}`, blockId },
    });
    moradorUnitId = ((await unit.json()) as { id: string }).id;
    const linked = await request.post(`/api/v1/residents/${moradorPersonId}/link-unit`, {
      headers: authHeaders(sindico, condominiumId),
      data: { unitId: moradorUnitId, relationType: 'OWNER' },
    });
    expect(linked.status()).toBe(201);
  });

  test('síndico publica para uma unidade: só quem mora nela vê, e rascunho não aparece', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const sindicoHeaders = authHeaders(sindico, condominiumId);
    const title = `Obra na unidade ${tag()}`;

    const created = await request.post('/api/v1/communications', {
      headers: sindicoHeaders,
      data: {
        title,
        body: 'Barulho das 8h às 17h.',
        audiences: [{ scope: 'UNIT', targetId: moradorUnitId }],
      },
    });
    expect(created.status()).toBe(201);
    const draft = (await created.json()) as CommunicationBody;
    expect(draft.status).toBe('DRAFT');

    const morador = await login(request, E2E_EMAIL);
    const moradorHeaders = authHeaders(morador, condominiumId);
    const titlesFor = async (headers: Record<string, string>) =>
      (
        (await (
          await request.get('/api/v1/communications', { headers, params: { limit: 100 } })
        ).json()) as { data: CommunicationBody[] }
      ).data.map((item) => item.title);

    expect(await titlesFor(moradorHeaders)).not.toContain(title);

    const published = await request.post(`/api/v1/communications/${draft.id}/publish`, {
      headers: sindicoHeaders,
    });
    expect(published.status()).toBe(200);
    expect(((await published.json()) as CommunicationBody).status).toBe('PUBLISHED');

    expect(await titlesFor(moradorHeaders)).toContain(title);

    const requester = await login(request, E2E_REQUESTER_EMAIL);
    const requesterHeaders = authHeaders(requester, condominiumId);
    expect(await titlesFor(requesterHeaders)).not.toContain(title);
    const hidden = await request.get(`/api/v1/communications/${draft.id}`, {
      headers: requesterHeaders,
    });
    expect(hidden.status()).toBe(404);

    const again = await request.post(`/api/v1/communications/${draft.id}/publish`, {
      headers: sindicoHeaders,
    });
    expect(again.status()).toBe(409);
    expect(((await again.json()) as ErrorBody).code).toBe('COMMUNICATION_ALREADY_PUBLISHED');
  });

  test('comunicado para o condomínio inteiro alcança qualquer membro', async ({ request }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const headers = authHeaders(sindico, condominiumId);
    const title = `Assembleia ${tag()}`;
    const created = await request.post('/api/v1/communications', {
      headers,
      data: { title, body: 'Quinta às 19h.', audiences: [{ scope: 'CONDOMINIUM' }] },
    });
    const communication = (await created.json()) as CommunicationBody;
    await request.post(`/api/v1/communications/${communication.id}/publish`, { headers });

    const requester = await login(request, E2E_REQUESTER_EMAIL);
    const detail = await request.get(`/api/v1/communications/${communication.id}`, {
      headers: authHeaders(requester, condominiumId),
    });
    expect(detail.status()).toBe(200);
    expect(((await detail.json()) as CommunicationBody).title).toBe(title);
  });

  test('destino de outro condomínio é recusado e morador não cria comunicado', async ({
    request,
  }) => {
    const prisma = createPrisma();
    let foreignUnitId: string;
    try {
      const unit = await prisma.unit.create({
        data: { condominiumId: otherCondominiumId, identifier: `EXT${tag()}` },
      });
      foreignUnitId = unit.id;
    } finally {
      await prisma.$disconnect();
    }

    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const foreign = await request.post('/api/v1/communications', {
      headers: authHeaders(sindico, condominiumId),
      data: {
        title: 'Destino externo',
        body: 'Não deveria.',
        audiences: [{ scope: 'UNIT', targetId: foreignUnitId }],
      },
    });
    expect(foreign.status()).toBe(400);
    expect(((await foreign.json()) as ErrorBody).code).toBe('AUDIENCE_TARGET_NOT_FOUND');

    const morador = await login(request, E2E_EMAIL);
    const forbidden = await request.post('/api/v1/communications', {
      headers: authHeaders(morador, condominiumId),
      data: { title: 'Não deveria', body: 'Texto', audiences: [{ scope: 'CONDOMINIUM' }] },
    });
    expect(forbidden.status()).toBe(403);
  });
});
