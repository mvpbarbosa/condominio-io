import type { Page, PageRequest } from '../../../../core/pagination/page';

export const RESIDENT_QUERY = Symbol('ResidentQuery');

export interface ResidentRow {
  personUnitId: string;
  personId: string;
  fullName: string;
  phone?: string;
  cpfLast4?: string;
  unitId: string;
  unitIdentifier: string;
  blockName?: string;
  relationType: string;
  startDate: Date;
  endDate?: Date;
}

export interface ResidentFilter {
  condominiumId: string;
  unitId?: string;
  // null significa sem restrição; uma lista restringe às unidades do próprio usuário.
  allowedUnitIds: string[] | null;
  includeEnded: boolean;
}

// Listagem é leitura pura com dados de três tabelas, então tem port próprio em vez de forçar o
// repositório do aggregate a montar a visão.
export interface ResidentQuery {
  findPage(filter: ResidentFilter, page: PageRequest): Promise<Page<ResidentRow>>;
}
