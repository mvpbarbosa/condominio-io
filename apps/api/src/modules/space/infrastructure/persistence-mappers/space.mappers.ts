import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { TimeRange } from '../../../../shared/domain/value-objects/time-range';
import {
  type ScheduleException,
  Space,
  type SpaceBlockEntry,
  SpaceStatus,
  type WeeklyScheduleEntry,
} from '../../domain/entities/space';
import type { CancellationPolicy, ReservationMode } from '../../domain/value-objects/space-rules';

export interface SpaceScheduleRow {
  id: string;
  weekday: number;
  startTime: string;
  endTime: string;
}

export interface SpaceExceptionRow {
  id: string;
  date: Date;
  isClosed: boolean;
  startTime: string | null;
  endTime: string | null;
}

export interface SpaceBlockRow {
  id: string;
  startAt: Date;
  endAt: Date;
  reason: string;
  createdBy: string;
  createdAt: Date;
}

export interface SpaceRow {
  id: string;
  condominiumId: string;
  name: string;
  type: string;
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationMode: string;
  reservationDuration: number | null;
  minimumAdvance: number;
  maximumAdvance: number;
  cancellationPolicy: unknown;
  reservationLimit: number | null;
  fee: { toFixed(digits: number): string } | null;
  status: string;
  createdAt: Date;
  schedules?: SpaceScheduleRow[];
  exceptions?: SpaceExceptionRow[];
  blocks?: SpaceBlockRow[];
}

// jsonb volta como unknown: campo ausente ou de tipo errado cai no padrão mais restritivo.
function toCancellationPolicy(value: unknown): CancellationPolicy {
  const raw = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  return {
    allowCancellation: raw.allowCancellation === true,
    minimumCancellationAdvance:
      typeof raw.minimumCancellationAdvance === 'number' ? raw.minimumCancellationAdvance : 0,
  };
}

export function toDateOnlyString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function toSpace(row: SpaceRow): Space {
  const schedule = (row.schedules ?? []).map((item): WeeklyScheduleEntry => ({
    id: item.id,
    weekday: item.weekday,
    range: TimeRange.create(item.startTime, item.endTime),
  }));
  const exceptions = (row.exceptions ?? []).map((item): ScheduleException => ({
    id: item.id,
    date: toDateOnlyString(item.date),
    isClosed: item.isClosed,
    range:
      item.isClosed || !item.startTime || !item.endTime
        ? undefined
        : TimeRange.create(item.startTime, item.endTime),
  }));
  const blocks = (row.blocks ?? []).map((item): SpaceBlockEntry => ({
    id: item.id,
    range: DateRange.create(item.startAt, item.endAt),
    reason: item.reason,
    createdBy: item.createdBy,
    createdAt: item.createdAt,
  }));

  return Space.restore(row.id, {
    condominiumId: row.condominiumId,
    name: row.name,
    type: row.type,
    rules: {
      capacity: row.capacity,
      guestLimit: row.guestLimit,
      approvalRequired: row.approvalRequired,
      reservationMode: row.reservationMode as ReservationMode,
      reservationDuration: row.reservationDuration ?? undefined,
      minimumAdvance: row.minimumAdvance,
      maximumAdvance: row.maximumAdvance,
      cancellationPolicy: toCancellationPolicy(row.cancellationPolicy),
      reservationLimit: row.reservationLimit ?? undefined,
      fee: row.fee ? row.fee.toFixed(2) : undefined,
    },
    status: row.status as SpaceStatus,
    schedule,
    exceptions,
    blocks,
    createdAt: row.createdAt,
  });
}
