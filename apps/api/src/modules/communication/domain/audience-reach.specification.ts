import { AudienceScope, type Communication } from './entities/communication';

export interface ReachOfUser {
  userId: string;
  unitIds: string[];
  blockIds: string[];
}

// O comunicado alcança o usuário quando algum destino cobre o condomínio, um bloco ou unidade onde
// ele tem vínculo aberto, ou ele mesmo (RN-055).
export function communicationReaches(communication: Communication, reach: ReachOfUser): boolean {
  return communication.audiences.some((audience) => {
    switch (audience.scope) {
      case AudienceScope.Condominium:
        return true;
      case AudienceScope.Block:
        return audience.targetId !== undefined && reach.blockIds.includes(audience.targetId);
      case AudienceScope.Unit:
        return audience.targetId !== undefined && reach.unitIds.includes(audience.targetId);
      case AudienceScope.Users:
        return audience.targetId === reach.userId;
    }
  });
}
