import { Inject, Injectable } from '@nestjs/common';
import { isUniqueViolation } from '../../../core/database/postgres-errors';
import { PrismaService } from '../../../core/database/prisma.service';
import { type Page, type PageRequest, pageOffset, toPage } from '../../../core/pagination/page';
import type { Prisma } from '../../../generated/prisma/client';
import { LicensePlate } from '../../../shared/domain/value-objects/license-plate';
import {
  UNIT_REPOSITORY,
  type UnitRepository,
} from '../../condominium/application/ports/unit.repository';
import {
  PERSON_UNIT_REPOSITORY,
  type PersonUnitRepository,
} from '../../people/application/ports/person-unit.repository';
import type {
  ParkingSpaceRepository,
  ParkingSpaceView,
  UnitAccess,
  VehicleRepository,
} from '../application/ports';
import { ParkingSpace, Vehicle } from '../domain/entities';
import { ParkingSpaceIdentifierTakenError, VehicleAlreadyRegisteredError } from '../domain/errors';

const IDENTIFIER_INDEX = 'parking_spaces_condominium_id_identifier_key';
const PLATE_INDEX = 'vehicles_unit_id_plate_key';

type ParkingSpaceRow = Prisma.ParkingSpaceGetPayload<object>;

function toParkingSpace(row: ParkingSpaceRow): ParkingSpace {
  return ParkingSpace.restore(row.id, {
    condominiumId: row.condominiumId,
    identifier: row.identifier,
    unitId: row.unitId ?? undefined,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class PrismaParkingSpaceRepository implements ParkingSpaceRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string, condominiumId: string): Promise<ParkingSpace | null> {
    const row = await this.prisma.client().parkingSpace.findFirst({ where: { id, condominiumId } });
    return row ? toParkingSpace(row) : null;
  }

  async existsWithIdentifier(condominiumId: string, identifier: string): Promise<boolean> {
    const found = await this.prisma.client().parkingSpace.findFirst({
      where: { condominiumId, identifier },
      select: { id: true },
    });
    return found !== null;
  }

  async findPage(
    filter: { condominiumId: string; unitId?: string },
    page: PageRequest,
  ): Promise<Page<ParkingSpaceView>> {
    const where: Prisma.ParkingSpaceWhereInput = {
      condominiumId: filter.condominiumId,
      ...(filter.unitId ? { unitId: filter.unitId } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.client().parkingSpace.findMany({
        where,
        include: { unit: { select: { identifier: true } } },
        orderBy: [{ identifier: 'asc' }, { id: 'asc' }],
        skip: pageOffset(page),
        take: page.limit,
      }),
      this.prisma.client().parkingSpace.count({ where }),
    ]);
    return toPage(
      rows.map((row): ParkingSpaceView => ({
        id: row.id,
        identifier: row.identifier,
        unitId: row.unitId ?? undefined,
        unitIdentifier: row.unit?.identifier,
        createdAt: row.createdAt,
      })),
      total,
      page,
    );
  }

  async save(space: ParkingSpace): Promise<void> {
    try {
      await this.prisma.client().parkingSpace.upsert({
        where: { id: space.id },
        create: {
          id: space.id,
          condominiumId: space.condominiumId,
          identifier: space.identifier,
          unitId: space.unitId ?? null,
          createdAt: space.createdAt,
        },
        update: { unitId: space.unitId ?? null },
      });
    } catch (error) {
      if (isUniqueViolation(error, IDENTIFIER_INDEX)) {
        throw new ParkingSpaceIdentifierTakenError();
      }
      throw error;
    }
  }
}

type VehicleRow = Prisma.VehicleGetPayload<object>;

function toVehicle(row: VehicleRow): Vehicle {
  return Vehicle.restore(row.id, {
    unitId: row.unitId,
    plate: LicensePlate.create(row.plate),
    model: row.model ?? undefined,
    color: row.color ?? undefined,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class PrismaVehicleRepository implements VehicleRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string, unitId: string): Promise<Vehicle | null> {
    const row = await this.prisma.client().vehicle.findFirst({ where: { id, unitId } });
    return row ? toVehicle(row) : null;
  }

  async findByUnit(unitId: string): Promise<Vehicle[]> {
    const rows = await this.prisma.client().vehicle.findMany({
      where: { unitId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toVehicle);
  }

  async existsWithPlate(unitId: string, plate: string): Promise<boolean> {
    const found = await this.prisma.client().vehicle.findFirst({
      where: { unitId, plate },
      select: { id: true },
    });
    return found !== null;
  }

  async save(vehicle: Vehicle): Promise<void> {
    try {
      await this.prisma.client().vehicle.create({
        data: {
          id: vehicle.id,
          unitId: vehicle.unitId,
          plate: vehicle.plate.value,
          model: vehicle.model ?? null,
          color: vehicle.color ?? null,
          createdAt: vehicle.createdAt,
        },
      });
    } catch (error) {
      if (isUniqueViolation(error, PLATE_INDEX)) {
        throw new VehicleAlreadyRegisteredError();
      }
      throw error;
    }
  }

  async delete(vehicle: Vehicle): Promise<void> {
    await this.prisma.client().vehicle.delete({ where: { id: vehicle.id } });
  }
}

@Injectable()
export class PeopleUnitAccessAdapter implements UnitAccess {
  constructor(
    @Inject(UNIT_REPOSITORY) private readonly units: UnitRepository,
    @Inject(PERSON_UNIT_REPOSITORY) private readonly links: PersonUnitRepository,
  ) {}

  async unitExistsInCondominium(unitId: string, condominiumId: string): Promise<boolean> {
    return (await this.units.findByIdForCondominium(unitId, condominiumId)) !== null;
  }

  unitIdsForUser(userId: string, condominiumId: string): Promise<string[]> {
    return this.links.findUnitIdsForUser(userId, condominiumId);
  }
}
