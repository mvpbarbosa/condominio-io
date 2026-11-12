import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Unit } from '../../domain/entities/unit';

export const UNIT_REPOSITORY = Symbol('UnitRepository');

export interface UnitFilter {
  condominiumId: string;
  blockId?: string;
}

export interface UnitRepository {
  findByIdForCondominium(id: string, condominiumId: string): Promise<Unit | null>;
  findManyForCondominium(ids: string[], condominiumId: string): Promise<Unit[]>;
  // Identificador repete entre blocos diferentes, nunca dentro do mesmo bloco (nem entre as
  // unidades sem bloco).
  existsWithIdentifier(
    condominiumId: string,
    blockId: string | undefined,
    identifier: string,
  ): Promise<boolean>;
  // Dos identificadores pedidos, os que já existem no bloco (ou entre as unidades sem bloco).
  findIdentifiers(
    condominiumId: string,
    blockId: string | undefined,
    identifiers: string[],
  ): Promise<string[]>;
  findPage(filter: UnitFilter, page: PageRequest): Promise<Page<Unit>>;
  // Trava de transação da estrutura do condomínio: criar o primeiro bloco e criar unidade sem
  // bloco não passam juntos, senão a unidade nasceria sem bloco num condomínio que já tem.
  lockStructure(condominiumId: string): Promise<void>;
  assignUnitsWithoutBlock(condominiumId: string, blockId: string): Promise<number>;
  save(unit: Unit): Promise<void>;
  saveMany(units: Unit[]): Promise<void>;
  // Unidade que ganhou vínculo, vaga, veículo ou reserva no meio do caminho não sai: a chave
  // estrangeira recusa, e o erro vira UnitInUseError.
  deleteMany(ids: string[], condominiumId: string): Promise<void>;
}
