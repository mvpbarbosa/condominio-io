import type { DomainEvent } from '../../../shared/domain/domain-event';

export interface ParkingSpaceSnapshot {
  identifier: string;
  unitId: string | null;
}

// Vaga é estrutura do condomínio: criar e trocar a unidade dela são operações administrativas
// auditadas (RN-069).
export class ParkingSpaceChanged implements DomainEvent {
  constructor(
    readonly name: 'parking.space.created' | 'parking.space.assigned',
    readonly parkingSpaceId: string,
    readonly condominiumId: string,
    readonly before: ParkingSpaceSnapshot | undefined,
    readonly after: ParkingSpaceSnapshot,
    readonly occurredAt: Date,
  ) {}
}

export class VehicleChanged implements DomainEvent {
  constructor(
    readonly name: 'parking.vehicle.registered' | 'parking.vehicle.removed',
    readonly vehicleId: string,
    readonly unitId: string,
    readonly plate: string,
    readonly occurredAt: Date,
  ) {}
}
