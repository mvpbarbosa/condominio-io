import { expect, test } from '@playwright/test';
import { createPrisma, E2E_EMAIL, E2E_SINDICO_EMAIL, loadAuthFixtures } from './support/fixtures';
import { authHeaders, login } from './support/session';

interface VehicleBody {
  id: string;
  plate: string;
  model?: string;
}

function tag(): string {
  return `${Date.now() % 1_000_000}`;
}

async function code(response: { json: () => Promise<unknown> }): Promise<string> {
  return ((await response.json()) as { code: string }).code;
}

// Cada execução recria os dados, então os testes deste arquivo rodam em série.
test.describe.configure({ mode: 'serial' });

test.describe('Garagem', () => {
  const run = tag();
  let condominiumId: string;
  let blockId: string;
  let moradorUnitId: string;
  let otherUnitId: string;

  test.beforeAll(async ({ request }) => {
    const prisma = createPrisma();
    let moradorPersonId: string;
    try {
      const fixtures = await loadAuthFixtures(prisma);
      condominiumId = fixtures.condominiumId;
      blockId = fixtures.blockId;
      moradorPersonId = fixtures.personId;
    } finally {
      await prisma.$disconnect();
    }

    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const unit = (identifier: string) =>
      request.post(`/api/v1/condominiums/${condominiumId}/units`, {
        headers: authHeaders(sindico),
        data: { identifier, blockId },
      });
    moradorUnitId = ((await (await unit(`GA${run}`)).json()) as { id: string }).id;
    otherUnitId = ((await (await unit(`GB${run}`)).json()) as { id: string }).id;
    await request.post(`/api/v1/residents/${moradorPersonId}/link-unit`, {
      headers: authHeaders(sindico, condominiumId),
      data: { unitId: moradorUnitId, relationType: 'OWNER' },
    });
  });

  test('síndico cria a vaga, liga à unidade e devolve ao condomínio; morador só lê', async ({
    request,
  }) => {
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const morador = await login(request, E2E_EMAIL);
    const path = `/api/v1/condominiums/${condominiumId}/parking-spaces`;

    const created = await request.post(path, {
      headers: authHeaders(sindico),
      data: { identifier: `v-${run}`, unitId: moradorUnitId },
    });
    expect(created.status()).toBe(201);
    const space = (await created.json()) as { id: string; identifier: string; unitId: string };
    expect(space).toMatchObject({ identifier: `V-${run}`, unitId: moradorUnitId });

    const repeated = await request.post(path, {
      headers: authHeaders(sindico),
      data: { identifier: `V-${run}` },
    });
    expect(repeated.status()).toBe(409);
    expect(await code(repeated)).toBe('PARKING_SPACE_IDENTIFIER_TAKEN');

    const listed = await request.get(path, {
      headers: authHeaders(morador),
      params: { unitId: moradorUnitId },
    });
    expect(listed.status()).toBe(200);
    const { data } = (await listed.json()) as {
      data: { identifier: string; unitIdentifier: string }[];
    };
    expect(data).toMatchObject([{ identifier: `V-${run}`, unitIdentifier: `GA${run}` }]);

    const released = await request.patch(`${path}/${space.id}`, {
      headers: authHeaders(sindico),
      data: { unitId: null },
    });
    expect(released.status()).toBe(200);
    expect(((await released.json()) as { unitId?: string }).unitId).toBeUndefined();

    const byMorador = await request.post(path, {
      headers: authHeaders(morador),
      data: { identifier: `M-${run}` },
    });
    expect(byMorador.status()).toBe(403);
  });

  test('morador cadastra, lista e remove o veículo da própria unidade (RN-027)', async ({
    request,
  }) => {
    const morador = await login(request, E2E_EMAIL);
    const headers = authHeaders(morador, condominiumId);
    const path = `/api/v1/units/${moradorUnitId}/vehicles`;

    const created = await request.post(path, {
      headers,
      data: { plate: 'abc-1d23', model: 'Onix', color: 'Prata' },
    });
    expect(created.status()).toBe(201);
    const vehicle = (await created.json()) as VehicleBody;
    expect(vehicle).toMatchObject({ plate: 'ABC1D23', model: 'Onix' });

    const repeated = await request.post(path, { headers, data: { plate: 'ABC1D23' } });
    expect(repeated.status()).toBe(409);
    expect(await code(repeated)).toBe('VEHICLE_ALREADY_REGISTERED');

    const listed = await request.get(path, { headers });
    expect(((await listed.json()) as VehicleBody[]).map((item) => item.plate)).toEqual(['ABC1D23']);

    const removed = await request.delete(`${path}/${vehicle.id}`, { headers });
    expect(removed.status()).toBe(204);
    expect((await (await request.get(path, { headers })).json()) as VehicleBody[]).toEqual([]);

    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const trail = await request.get('/api/v1/audit-logs', {
      headers: authHeaders(sindico, condominiumId),
      params: { resourceId: vehicle.id },
    });
    const actions = ((await trail.json()) as { data: { action: string }[] }).data.map(
      (entry) => entry.action,
    );
    expect(actions).toEqual(['parking.vehicle.removed', 'parking.vehicle.registered']);
  });

  test('morador não cadastra nem vê veículo de unidade sem vínculo; síndico gere todas', async ({
    request,
  }) => {
    const morador = await login(request, E2E_EMAIL);
    const sindico = await login(request, E2E_SINDICO_EMAIL);
    const path = `/api/v1/units/${otherUnitId}/vehicles`;

    const forbiddenCreate = await request.post(path, {
      headers: authHeaders(morador, condominiumId),
      data: { plate: 'XYZ9A87' },
    });
    const forbiddenList = await request.get(path, {
      headers: authHeaders(morador, condominiumId),
    });
    expect(forbiddenCreate.status()).toBe(403);
    expect(await code(forbiddenCreate)).toBe('VEHICLE_UNIT_NOT_ALLOWED');
    expect(forbiddenList.status()).toBe(403);

    const bySindico = await request.post(path, {
      headers: authHeaders(sindico, condominiumId),
      data: { plate: 'XYZ9A87' },
    });
    expect(bySindico.status()).toBe(201);

    const unknownUnit = await request.get(
      '/api/v1/units/00000000-0000-4000-8000-000000000000/vehicles',
      { headers: authHeaders(sindico, condominiumId) },
    );
    expect(unknownUnit.status()).toBe(404);
    expect(await code(unknownUnit)).toBe('UNIT_NOT_FOUND');
  });
});
