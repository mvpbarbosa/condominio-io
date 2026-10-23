import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Page, Reservation, ReservationStatus } from './types';
import { fetchAllUnits, unitLabel } from './units';

export interface Space {
  id: string;
  name: string;
  type: string;
  status: 'ACTIVE' | 'INACTIVE';
  capacity: number;
  guestLimit: number;
  approvalRequired: boolean;
  reservationMode?: 'FIXED' | 'FULL_PERIOD';
  // Ausente no dia inteiro: a reserva é a faixa de funcionamento do dia.
  reservationDuration?: number;
  schedule: { weekday: number; startTime: string; endTime: string }[];
}

export interface Period {
  startAt: string;
  endAt: string;
}

export interface Availability {
  date: string;
  timeZone: string;
  reservationMode?: 'FIXED' | 'FULL_PERIOD';
  reservationDurationMinutes?: number;
  slots: Period[];
}

export interface UnitOption {
  id: string;
  label: string;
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

// Quem administra reservas escolhe qualquer unidade, todas as páginas delas; morador, só as
// unidades em que tem vínculo aberto, que a API devolve em GET /residents com o escopo dele
// (RN-037). O nome leva o bloco: o mesmo número pode existir em blocos diferentes.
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
        const [units, blocks] = await Promise.all([
          fetchAllUnits(condominiumId as string),
          api<{ id: string; name: string }[] | Page<{ id: string; name: string }>>(
            `condominiums/${condominiumId}/blocks`,
          ),
        ]);
        const blockNames = new Map(
          (Array.isArray(blocks) ? blocks : blocks.data).map((block) => [block.id, block.name]),
        );
        return units.map((unit) => ({ id: unit.id, label: unitLabel(unit, blockNames) }));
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
          row.blockName ? `${row.blockName} · ${row.unitIdentifier}` : row.unitIdentifier,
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

const ACTION_DONE: Record<ReservationAction, string> = {
  approve: 'Reserva aprovada.',
  reject: 'Reserva recusada.',
  cancel: 'Reserva cancelada.',
};

export function useReservationAction(condominiumId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, action }: { id: string; action: ReservationAction }) =>
      api<Reservation>(`reservations/${id}/${action}`, { method: 'POST', condominiumId }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['reservations', condominiumId] }),
    meta: {
      success: ({ action }: { action: ReservationAction }) => ACTION_DONE[action],
    },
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
