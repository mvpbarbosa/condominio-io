import type { ConfigService } from '@nestjs/config';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { EnvironmentVariables } from '../../src/core/config/env.validation';
import { PrismaService } from '../../src/core/database/prisma.service';
import { ParkingSpace, Vehicle } from '../../src/modules/parking/domain/entities';
import {
  ParkingSpaceIdentifierTakenError,
  VehicleAlreadyRegisteredError,
} from '../../src/modules/parking/domain/errors';
import {
  PrismaParkingSpaceRepository,
  PrismaVehicleRepository,
} from '../../src/modules/parking/infrastructure/prisma-parking.repositories';
import { TEST_DATABASE_URL, truncateAllTables } from './support/database';

const config = {
  get: () => TEST_DATABASE_URL,
} as unknown as ConfigService<EnvironmentVariables, true>;

const prisma = new PrismaService(config);
const spaces = new PrismaParkingSpaceRepository(prisma);
const vehicles = new PrismaVehicleRepository(prisma);

const NOW = new Date('2026-09-30T12:00:00Z');

interface Context {
  condominiumId: string;
  unitId: string;
  otherUnitId: string;
}

async function seed(): Promise<Context> {
  const tenant = await prisma.tenant.create({ data: { name: 'Tenant garagem' } });
  const condominium = await prisma.condominium.create({
    data: {
      tenantId: tenant.id,
      name: 'Residencial Garagem',
      legalName: 'Residencial Garagem LTDA',
      document: 'doc-garagem',
      address: {},
    },
  });
  const unit = await prisma.unit.create({
    data: { condominiumId: condominium.id, identifier: '101' },
  });
  const otherUnit = await prisma.unit.create({
    data: { condominiumId: condominium.id, identifier: '102' },
  });
  return { condominiumId: condominium.id, unitId: unit.id, otherUnitId: otherUnit.id };
}

describe('garagem no Postgres', () => {
  let context: Context;

  beforeEach(async () => {
    await truncateAllTables(prisma);
    context = await seed();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('o índice único barra identificador de vaga repetido mesmo sem a checagem de aplicação', async () => {
    await spaces.save(
      ParkingSpace.create({ condominiumId: context.condominiumId, identifier: 'G-01', now: NOW }),
    );

    await expect(
      spaces.save(
        ParkingSpace.create({ condominiumId: context.condominiumId, identifier: 'g-01', now: NOW }),
      ),
    ).rejects.toBeInstanceOf(ParkingSpaceIdentifierTakenError);
  });

  it('lista as vagas por identificador com a unidade de cada uma e filtra por unidade', async () => {
    const g2 = ParkingSpace.create({
      condominiumId: context.condominiumId,
      identifier: 'G-02',
      unitId: context.unitId,
      now: NOW,
    });
    await spaces.save(g2);
    await spaces.save(
      ParkingSpace.create({ condominiumId: context.condominiumId, identifier: 'G-01', now: NOW }),
    );
    g2.assign(context.otherUnitId, NOW);
    await spaces.save(g2);

    const page = await spaces.findPage(
      { condominiumId: context.condominiumId },
      { page: 1, limit: 20 },
    );
    const ofUnit = await spaces.findPage(
      { condominiumId: context.condominiumId, unitId: context.otherUnitId },
      { page: 1, limit: 20 },
    );

    expect(page.data.map((view) => [view.identifier, view.unitIdentifier])).toEqual([
      ['G-01', undefined],
      ['G-02', '102'],
    ]);
    expect(ofUnit.data.map((view) => view.identifier)).toEqual(['G-02']);
  });

  it('a mesma placa não entra duas vezes na unidade, mas pode estar em outra', async () => {
    const register = (unitId: string) =>
      Vehicle.register({ unitId, plate: 'ABC1D23', model: 'Onix', now: NOW });
    await vehicles.save(register(context.unitId));

    await expect(vehicles.save(register(context.unitId))).rejects.toBeInstanceOf(
      VehicleAlreadyRegisteredError,
    );
    await expect(vehicles.save(register(context.otherUnitId))).resolves.toBeUndefined();

    const found = await vehicles.findByUnit(context.unitId);
    expect(found.map((vehicle) => [vehicle.plate.value, vehicle.model])).toEqual([
      ['ABC1D23', 'Onix'],
    ]);
  });

  it('remove o veículo sem tocar no de outra unidade', async () => {
    const mine = Vehicle.register({ unitId: context.unitId, plate: 'ABC1234', now: NOW });
    const theirs = Vehicle.register({ unitId: context.otherUnitId, plate: 'ABC1234', now: NOW });
    await vehicles.save(mine);
    await vehicles.save(theirs);

    await vehicles.delete(mine);

    expect(await vehicles.findById(mine.id, context.unitId)).toBeNull();
    expect(await vehicles.findById(theirs.id, context.otherUnitId)).not.toBeNull();
    expect(await vehicles.findById(theirs.id, context.unitId)).toBeNull();
  });
});
