import type { Page, PageRequest } from '../../../../core/pagination/page';
import type { Request, RequestStatus } from '../../domain/entities/request';

export const REQUEST_REPOSITORY = Symbol('RequestRepository');

export interface RequestFilter {
  condominiumId: string;
  status?: RequestStatus;
  // Definido quando o usuário só pode ver os próprios pedidos.
  requestedByUserId?: string;
}

export interface RequestRepository {
  findByIdForCondominium(id: string, condominiumId: string): Promise<Request | null>;
  findPage(filter: RequestFilter, page: PageRequest): Promise<Page<Request>>;
  save(request: Request): Promise<void>;
}
