import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Page } from './types';
import { fetchAllUnits, type UnitRow } from './units';

export type RelationType = 'OWNER' | 'RESIDENT' | 'TENANT' | 'DEPENDENT';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface ParkingSpace {
  id: string;
  identifier: string;
  unitId?: string;
  unitIdentifier?: string;
  createdAt: string;
}

export interface Resident {
  personUnitId: string;
  personId: string;
  fullName: string;
  phone?: string;
  cpfLast4?: string;
  unitId: string;
  unitIdentifier: string;
  blockName?: string;
  relationType: RelationType;
  startDate: string;
  endDate?: string;
}

export interface NewResident {
  fullName: string;
  unitId: string;
  relationType: RelationType;
  cpf?: string;
  phone?: string;
}

export interface ChangeRequest {
  id: string;
  type: 'RESIDENT_UPDATE';
  payload: { fullName?: string; phone?: string };
  status: RequestStatus;
  requestedByUserId: string;
  requesterName?: string;
  reviewedAt?: string;
  createdAt: string;
}

export function useUnitRows(condominiumId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['units', condominiumId],
    enabled: Boolean(condominiumId) && enabled,
    queryFn: () => fetchAllUnits(condominiumId as string),
  });
}

export interface ResidentMatch {
  personId: string;
  fullName: string;
  phone?: string;
  units: { unitId: string; identifier: string; blockId?: string; relationType: RelationType }[];
}

// Procura em Moradores pelo CPF; 404 é "ninguém com este CPF neste condomínio". É POST para o CPF
// não ir na URL.
export function useResidentLookup(condominiumId: string | undefined) {
  return useMutation({
    mutationFn: (cpf: string) =>
      api<ResidentMatch>('residents/lookup', { method: 'POST', condominiumId, body: { cpf } }),
  });
}

export interface DeletedUnits {
  deleted: string[];
  kept: { unitId: string; identifier: string; blockId?: string; reasons: string[] }[];
}

export interface BulkUnitsResult {
  created: UnitRow[];
  skipped: { blockId?: string; identifier: string }[];
}

export function useStructureActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  const refreshUnits = async () => {
    await client.invalidateQueries({ queryKey: ['units', condominiumId] });
    await client.invalidateQueries({ queryKey: ['unit-options', condominiumId] });
  };
  return {
    // O primeiro bloco recebe as unidades sem bloco, então a lista de unidades muda junto.
    createBlock: useMutation({
      mutationFn: (name: string) =>
        api<{ id: string; name: string; adoptedUnits: number }>(
          `condominiums/${condominiumId}/blocks`,
          { method: 'POST', body: { name } },
        ),
      onSuccess: async () => {
        await client.invalidateQueries({ queryKey: ['blocks', condominiumId] });
        await refreshUnits();
      },
      meta: { success: 'Bloco criado.' },
    }),
    createUnit: useMutation({
      mutationFn: (unit: { identifier: string; blockId?: string }) =>
        api<UnitRow>(`condominiums/${condominiumId}/units`, { method: 'POST', body: unit }),
      onSuccess: refreshUnits,
      meta: { success: 'Unidade criada.' },
    }),
    // O resultado (criadas e já existentes) aparece no próprio cartão, sem aviso solto.
    createUnits: useMutation({
      mutationFn: (batch: { identifiers: string[]; blockIds: string[] }) =>
        api<BulkUnitsResult>(`condominiums/${condominiumId}/units/bulk`, {
          method: 'POST',
          body: batch,
        }),
      onSuccess: refreshUnits,
    }),
    // O resultado diz quais saíram e quais ficaram com o motivo: a tela mostra, sem aviso solto.
    deleteUnits: useMutation({
      mutationFn: (unitIds: string[]) =>
        api<DeletedUnits>(`condominiums/${condominiumId}/units/delete`, {
          method: 'POST',
          body: { unitIds },
        }),
      onSuccess: refreshUnits,
    }),
    moveUnit: useMutation({
      mutationFn: ({ unitId, blockId }: { unitId: string; blockId: string }) =>
        api<UnitRow>(`condominiums/${condominiumId}/units/${unitId}`, {
          method: 'PATCH',
          body: { blockId },
        }),
      onSuccess: refreshUnits,
      meta: { success: 'A unidade mudou de bloco.' },
    }),
  };
}

export function useParkingSpaces(condominiumId: string | undefined) {
  return useQuery({
    queryKey: ['parking-spaces', condominiumId],
    enabled: Boolean(condominiumId),
    queryFn: async () =>
      (
        await api<Page<ParkingSpace>>(`condominiums/${condominiumId}/parking-spaces`, {
          query: { limit: 100 },
        })
      ).data,
  });
}

export function useParkingActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['parking-spaces', condominiumId] });
  return {
    create: useMutation({
      mutationFn: (space: { identifier: string; unitId?: string }) =>
        api<ParkingSpace>(`condominiums/${condominiumId}/parking-spaces`, {
          method: 'POST',
          body: space,
        }),
      onSuccess: refresh,
      meta: { success: 'Vaga criada.' },
    }),
    assign: useMutation({
      mutationFn: ({ spaceId, unitId }: { spaceId: string; unitId: string | null }) =>
        api<ParkingSpace>(`condominiums/${condominiumId}/parking-spaces/${spaceId}`, {
          method: 'PATCH',
          body: { unitId },
        }),
      onSuccess: refresh,
      meta: {
        success: ({ unitId }: { unitId: string | null }) =>
          unitId ? 'Vaga ligada à unidade.' : 'Vaga devolvida ao condomínio.',
      },
    }),
  };
}

export function useResidents(
  condominiumId: string | undefined,
  filter: { unitId?: string; includeEnded: boolean },
) {
  return useQuery({
    queryKey: ['residents', condominiumId, filter],
    enabled: Boolean(condominiumId),
    queryFn: () =>
      api<Page<Resident>>('residents', {
        condominiumId,
        query: {
          unitId: filter.unitId,
          includeEnded: filter.includeEnded || undefined,
          sort: 'fullName:asc',
          limit: 100,
        },
      }),
  });
}

export function useResidentActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ['residents', condominiumId] });
    await client.invalidateQueries({ queryKey: ['unit-options', condominiumId] });
  };
  return {
    register: useMutation({
      mutationFn: (resident: NewResident) =>
        api<{ id: string }>('residents', { method: 'POST', condominiumId, body: resident }),
      onSuccess: refresh,
      meta: { success: 'Morador cadastrado.' },
    }),
    link: useMutation({
      mutationFn: ({
        personId,
        unitId,
        relationType,
      }: {
        personId: string;
        unitId: string;
        relationType: RelationType;
      }) =>
        api<{ id: string }>(`residents/${personId}/link-unit`, {
          method: 'POST',
          condominiumId,
          body: { unitId, relationType },
        }),
      onSuccess: refresh,
    }),
    unlink: useMutation({
      mutationFn: ({ personId, unitId }: { personId: string; unitId: string }) =>
        api<{ id: string }>(`residents/${personId}/unlink-unit`, {
          method: 'POST',
          condominiumId,
          body: { unitId },
        }),
      onSuccess: refresh,
      meta: { success: 'Vínculo encerrado. Ele continua no histórico.' },
    }),
  };
}

export function useChangeRequests(condominiumId: string | undefined, status?: RequestStatus) {
  return useQuery({
    queryKey: ['requests', condominiumId, status ?? 'all'],
    enabled: Boolean(condominiumId),
    queryFn: () =>
      api<Page<ChangeRequest>>('requests', {
        condominiumId,
        query: { status, sort: 'createdAt:desc', limit: 50 },
      }),
  });
}

export function useRequestActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  return {
    open: useMutation({
      mutationFn: (payload: { fullName?: string; phone?: string }) =>
        api<ChangeRequest>('requests', {
          method: 'POST',
          condominiumId,
          body: { type: 'RESIDENT_UPDATE', payload },
        }),
      onSuccess: () => client.invalidateQueries({ queryKey: ['requests', condominiumId] }),
    }),
    review: useMutation({
      mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
        api<ChangeRequest>(`requests/${id}/${decision}`, { method: 'POST', condominiumId }),
      onSuccess: async () => {
        await client.invalidateQueries({ queryKey: ['requests', condominiumId] });
        await client.invalidateQueries({ queryKey: ['residents', condominiumId] });
        await client.invalidateQueries({ queryKey: ['members', condominiumId] });
      },
      meta: {
        success: ({ decision }: { decision: 'approve' | 'reject' }) =>
          decision === 'approve' ? 'Pedido aprovado e aplicado ao cadastro.' : 'Pedido recusado.',
      },
    }),
  };
}
