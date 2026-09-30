import type { Audience } from '../../domain/entities/communication';
import type { AudienceReach } from './communication.repository';

export const AUDIENCE_DIRECTORY = Symbol('AudienceDirectory');

// Leitura de outros contextos (blocos, unidades, vínculos e membership) só para resolver público.
export interface AudienceDirectory {
  // Todo bloco, unidade e usuário citado precisa pertencer ao condomínio do comunicado.
  targetsExist(condominiumId: string, audiences: readonly Audience[]): Promise<boolean>;
  reachOf(userId: string, condominiumId: string): Promise<AudienceReach>;
}
