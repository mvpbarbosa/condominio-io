import { PersonUnit, RelationType } from '../../domain/entities/person-unit';
import {
  Request,
  RequestStatus,
  RequestType,
  type ResidentUpdatePayload,
} from '../../domain/entities/request';

export interface PersonUnitRow {
  id: string;
  personId: string;
  unitId: string;
  relationType: string;
  startDate: Date;
  endDate: Date | null;
  createdAt: Date;
}

export interface RequestRow {
  id: string;
  condominiumId: string;
  requestedByUserId: string;
  type: string;
  payload: unknown;
  status: string;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
}

export function toPersonUnit(row: PersonUnitRow): PersonUnit {
  return PersonUnit.restore(row.id, {
    personId: row.personId,
    unitId: row.unitId,
    relationType: row.relationType as RelationType,
    startDate: row.startDate,
    endDate: row.endDate ?? undefined,
    createdAt: row.createdAt,
  });
}

// jsonb volta como unknown: só os campos conhecidos e textuais entram no domínio.
function toResidentUpdatePayload(value: unknown): ResidentUpdatePayload {
  if (typeof value !== 'object' || value === null) return {};
  const { fullName, phone } = value as Record<string, unknown>;
  return {
    ...(typeof fullName === 'string' ? { fullName } : {}),
    ...(typeof phone === 'string' ? { phone } : {}),
  };
}

export function toRequest(row: RequestRow): Request {
  return Request.restore(row.id, {
    condominiumId: row.condominiumId,
    requestedByUserId: row.requestedByUserId,
    type: row.type as RequestType,
    payload: toResidentUpdatePayload(row.payload),
    status: row.status as RequestStatus,
    reviewedByUserId: row.reviewedByUserId ?? undefined,
    reviewedAt: row.reviewedAt ?? undefined,
    createdAt: row.createdAt,
  });
}
