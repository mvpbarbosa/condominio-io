import { BadRequestException } from '@nestjs/common';

export const DEFAULT_PAGE = 1;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 100;

export type SortDirection = 'asc' | 'desc';

export interface SortOrder {
  field: string;
  direction: SortDirection;
}

export interface PageRequest {
  page: number;
  limit: number;
  sort?: SortOrder;
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
}

export interface Page<T> {
  data: T[];
  meta: PageMeta;
}

export function pageOffset(request: PageRequest): number {
  return (request.page - 1) * request.limit;
}

export function toPage<T>(data: T[], total: number, request: PageRequest): Page<T> {
  return { data, meta: { page: request.page, limit: request.limit, total } };
}

// Campo de ordenação vem do cliente, então só o que o endpoint declara é aceito: evita ordenar
// por coluna arbitrária e vazar estrutura do banco.
export function parseSort(
  value: string | undefined,
  allowedFields: readonly string[],
): SortOrder | undefined {
  if (!value) return undefined;

  const [field, direction = 'asc'] = value.split(':');
  if (!allowedFields.includes(field) || (direction !== 'asc' && direction !== 'desc')) {
    throw new BadRequestException({
      code: 'VALIDATION_ERROR',
      message: `sort must be one of ${allowedFields.join(', ')} with :asc or :desc`,
    });
  }
  return { field, direction };
}
