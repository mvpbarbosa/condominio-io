export const UNIT_USAGE = Symbol('UnitUsage');

// O que prende a unidade ao histórico do condomínio e impede apagá-la (ADR-0034).
export enum UnitUsageReason {
  // Qualquer vínculo, aberto ou encerrado: histórico de morador nunca se apaga.
  Residents = 'RESIDENTS',
  Reservations = 'RESERVATIONS',
  Vehicles = 'VEHICLES',
  // Vaga ligada agora: basta voltar a vaga para o condomínio.
  ParkingSpaces = 'PARKING_SPACES',
  // Público de comunicado, publicado ou rascunho.
  Communications = 'COMMUNICATIONS',
}

export interface UnitUsage {
  // Só as unidades que têm algum uso aparecem no mapa.
  reasonsFor(unitIds: string[]): Promise<Map<string, UnitUsageReason[]>>;
}
