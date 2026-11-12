import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import { type UnitUsage, UnitUsageReason } from '../../application/ports/unit-usage';

// Lê as tabelas de outros módulos só para contar, como o diretório de público dos comunicados faz
// com unidades e blocos. Quem garante no fim é a chave estrangeira: unidade com vínculo, vaga,
// veículo ou reserva não sai do banco.
@Injectable()
export class PrismaUnitUsage implements UnitUsage {
  constructor(private readonly prisma: PrismaService) {}

  async reasonsFor(unitIds: string[]): Promise<Map<string, UnitUsageReason[]>> {
    const client = this.prisma.client();
    const inUnits = { unitId: { in: unitIds } };
    const reasons = new Map<string, UnitUsageReason[]>();
    const add = (ids: (string | null)[], reason: UnitUsageReason) => {
      for (const id of ids) {
        if (id) reasons.set(id, [...(reasons.get(id) ?? []), reason]);
      }
    };

    const residents = await client.personUnit.groupBy({ by: ['unitId'], where: inUnits });
    add(
      residents.map((row) => row.unitId),
      UnitUsageReason.Residents,
    );
    const reservations = await client.reservation.groupBy({ by: ['unitId'], where: inUnits });
    add(
      reservations.map((row) => row.unitId),
      UnitUsageReason.Reservations,
    );
    const vehicles = await client.vehicle.groupBy({ by: ['unitId'], where: inUnits });
    add(
      vehicles.map((row) => row.unitId),
      UnitUsageReason.Vehicles,
    );
    const parking = await client.parkingSpace.groupBy({ by: ['unitId'], where: inUnits });
    add(
      parking.map((row) => row.unitId),
      UnitUsageReason.ParkingSpaces,
    );
    const audiences = await client.communicationAudience.groupBy({
      by: ['targetId'],
      where: { scope: 'UNIT', targetId: { in: unitIds } },
    });
    add(
      audiences.map((row) => row.targetId),
      UnitUsageReason.Communications,
    );
    return reasons;
  }
}
