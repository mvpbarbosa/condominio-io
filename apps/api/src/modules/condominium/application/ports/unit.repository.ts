import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Unit } from '../../domain/entities/unit';

export const UNIT_REPOSITORY = Symbol('UnitRepository');

export interface UnitFilter {
  condominiumId: string;
  blockId?: string;
}

export interface UnitRepository {
  findByIdForCondominium(id: string, condominiumId: string): Promise<Unit | null>;
  // Identificador repete entre blocos diferentes, nunca dentro do mesmo bloco (nem entre as
  // unidades sem bloco).
  existsWithIdentifier(
    condominiumId: string,
    blockId: string | undefined,
    identifier: string,
  ): Promise<boolean>;
  findPage(filter: UnitFilter, page: PageRequest): Promise<Page<Unit>>;
  save(unit: Unit): Promise<void>;
}
