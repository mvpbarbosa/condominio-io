import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Page, Reservation, ReservationStatus } from './types';

export interface Space {
  id: string;
  name: string;
  type: string;
  status: 'ACTIVE' | 'INACTIVE';
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationDuration: number;
  schedule: { weekday: number; startTime: string; endTime: string }[];
}

export interface Period {
  startAt: string;
  endAt: string;
}

export interface Availability {
  date: string;
  timeZone: string;
  reservationDurationMinutes: number;
  slots: Period[];
}

export interface UnitOption {
  id: string;
  label: string;
}

interface UnitRow {
  id: string;
  identifier: string;
}

interface ResidentRow {
  personId: string;
  unitId: string;
  unitIdentifier: string;
  blockName?: string;
}

export interface ReservationFilter {
  status?: ReservationStatus;
  from?: string;
  to?: string;
  sort: 'startAt:asc' | 'startAt:desc';
}

export function useSpaces(condominiumId: string | undefined) {
  return useQuery({
    queryKey: ['spaces', condominiumId],
    enabled: Boolean(condominiumId),
    queryFn: async () =>
      (await api<Page<Space>>('spaces', { condominiumId, query: { limit: 100 } })).data,
  });
}

export function useAvailability(
  condominiumId: string | undefined,
  spaceId: string | undefined,
  date: string | undefined,
) {
  return useQuery({
    queryKey: ['availability', condominiumId, spaceId, date],
    enabled: Boolean(condominiumId && spaceId && date),
    queryFn: () =>
      api<Availability>(`spaces/${spaceId}/availability`, { condominiumId, query: { date } }),
  });
}

// Quem administra reservas escolhe qualquer unidade; morador, só as unidades em que tem vínculo
// aberto, que a API devolve em GET /residents com o escopo dele (RN-037).
export function useUnitOptions(
  condominiumId: string | undefined,
  personId: string,
  managesReservations: boolean,
) {
  return useQuery({
    queryKey: ['unit-options', condominiumId, managesReservations],
    enabled: Boolean(condominiumId),
    queryFn: async (): Promise<UnitOption[]> => {
      if (managesReservations) {
        const units = await api<Page<UnitRow>>(`condominiums/${condominiumId}/units`, {
          query: { limit: 100 },
        });
        return units.data.map((unit) => ({ id: unit.id, label: unit.identifier }));
      }
      const residents = await api<Page<ResidentRow>>('residents', {
        condominiumId,
        query: { limit: 100 },
      });
      const own = new Map<string, string>();
      for (const row of residents.data) {
        if (row.personId !== personId) continue;
        own.set(
          row.unitId,
          row.blockName ? `${row.blockName} ${row.unitIdentifier}` : row.unitIdentifier,
        );
      }
      return [...own].map(([id, label]) => ({ id, label }));
    },
  });
}

export function useReservations(condominiumId: string | undefined, filter: ReservationFilter) {
  return useQuery({
    queryKey: ['reservations', condominiumId, filter],
    enabled: Boolean(condominiumId),
    queryFn: () =>
      api<Page<Reservation>>('reservations', {
        condominiumId,
        query: { ...filter, limit: 50 },
      }),
  });
}

export type ReservationAction = 'approve' | 'reject' | 'cancel';

export function useReservationAction(condominiumId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: ReservationAction }) =>
      api<Reservation>(`reservations/${id}/${action}`, { method: 'POST', condominiumId }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['reservations', condominiumId] }),
  });
}

export interface NewReservation {
  spaceId: string;
  unitId: string;
  startAt: string;
  endAt: string;
  guests: { name: string; phone?: string }[];
  visitorVehicles: { plate: string; model?: string }[];
}

export function useCreateReservation(condominiumId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (reservation: NewReservation) =>
      api<Reservation>('reservations', { method: 'POST', condominiumId, body: reservation }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ['reservations', condominiumId] });
      await client.invalidateQueries({ queryKey: ['availability', condominiumId] });
    },
  });
}

// Regra do espaço violada volta com o campo em details (docs/04); a tela explica o que ajustar.
const POLICY_MESSAGES: Record<string, string> = {
  guests: 'O número de convidados passa do limite do espaço.',
  startAt: 'Esse horário está fora da antecedência permitida ou da grade do espaço.',
  endAt: 'A duração não confere com a do espaço.',
  unitId: 'A unidade atingiu o limite de reservas do mês ou está impedida de reservar.',
};

export function policyMessage(details: unknown, fallback: string): string {
  if (!Array.isArray(details)) return fallback;
  const field = (details[0] as { field?: unknown } | undefined)?.field;
  return typeof field === 'string' ? (POLICY_MESSAGES[field] ?? fallback) : fallback;
}
