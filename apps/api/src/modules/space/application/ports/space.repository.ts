import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Space, SpaceStatus } from '../../domain/entities/space';

export const SPACE_REPOSITORY = Symbol('SpaceRepository');

export interface SpaceFilter {
  condominiumId: string;
  status?: SpaceStatus;
}

export interface SpaceRepository {
  // Carrega o aggregate com a grade, as exceções a partir de ontem e os bloqueios que ainda não
  // terminaram: é o que as regras de disponibilidade usam.
  findByIdForCondominium(id: string, condominiumId: string): Promise<Space | null>;
  findPage(filter: SpaceFilter, page: PageRequest): Promise<Page<Space>>;
  existsWithName(condominiumId: string, name: string, exceptId?: string): Promise<boolean>;
  save(space: Space): Promise<void>;
}
