import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Communication } from '../../domain/entities/communication';

export const COMMUNICATION_REPOSITORY = Symbol('CommunicationRepository');

// Quem o comunicado alcança: o condomínio inteiro, os blocos e unidades do usuário e ele próprio.
export interface AudienceReach {
  userId: string;
  unitIds: string[];
  blockIds: string[];
}

export interface CommunicationFilter {
  condominiumId: string;
  // null para quem administra comunicados: vê tudo, inclusive rascunho.
  reach: AudienceReach | null;
}

export interface CommunicationRepository {
  findByIdForCondominium(id: string, condominiumId: string): Promise<Communication | null>;
  findPage(filter: CommunicationFilter, page: PageRequest): Promise<Page<Communication>>;
  save(communication: Communication): Promise<void>;
}
