import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NewSpace, SpaceChanges, SpaceView } from '@/lib/space-form';
import { api } from './client';
import type { Space } from './reservations';
import type { Page } from './types';

export interface Role {
  id: string;
  name: string;
  isSystemDefault: boolean;
  permissionKeys: string[];
}

export interface Member {
  membershipId: string;
  userId: string;
  personId: string;
  fullName: string;
  email: string;
  userStatus: string;
  status: 'ACTIVE' | 'SUSPENDED';
  roles: { id: string; name: string }[];
  createdAt: string;
}

export interface Invitation {
  id: string;
  personId: string;
  destination: string;
  status: string;
  roleId?: string;
  expiresAt: string;
  createdAt: string;
}

export interface CreatedInvitation extends Invitation {
  token: string;
  // O link também foi por email ao convidado (ADR-0028).
  emailSent: boolean;
}

export interface AuditEntry {
  id: string;
  action: string;
  resource: string;
  resourceId: string;
  actorUserId?: string;
  actorName?: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  requestId: string;
  createdAt: string;
}

export function useRoles(condominiumId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: ['roles', condominiumId],
    enabled: Boolean(condominiumId) && enabled,
    queryFn: () => api<Role[]>('roles', { condominiumId }),
  });
}

export function useRoleActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['roles', condominiumId] });
  return {
    create: useMutation({
      mutationFn: (role: { name: string; permissionKeys: string[] }) =>
        api<Role>('roles', { method: 'POST', condominiumId, body: role }),
      onSuccess: refresh,
      meta: { success: 'Papel criado.' },
    }),
    replacePermissions: useMutation({
      mutationFn: ({ roleId, permissionKeys }: { roleId: string; permissionKeys: string[] }) =>
        api<Role>(`roles/${roleId}/permissions`, {
          method: 'PATCH',
          condominiumId,
          body: { permissionKeys },
        }),
      onSuccess: refresh,
      meta: { success: 'Permissões do papel salvas.' },
    }),
  };
}

export function useInvitations(condominiumId: string | undefined) {
  return useQuery({
    queryKey: ['invitations', condominiumId],
    enabled: Boolean(condominiumId),
    queryFn: () => api<Invitation[]>('invitations', { condominiumId }),
  });
}

export function useCreateInvitation(condominiumId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { fullName: string; email: string; cpf: string; roleId?: string }) =>
      api<CreatedInvitation>('invitations', { method: 'POST', condominiumId, body: input }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['invitations', condominiumId] }),
  });
}

export function useMembers(condominiumId: string | undefined) {
  return useQuery({
    queryKey: ['members', condominiumId],
    enabled: Boolean(condominiumId),
    queryFn: () => api<Page<Member>>('members', { condominiumId, query: { limit: 100 } }),
  });
}

export function useMemberActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['members', condominiumId] });
  return {
    replaceRoles: useMutation({
      mutationFn: ({ membershipId, roleIds }: { membershipId: string; roleIds: string[] }) =>
        api<Member>(`members/${membershipId}/roles`, {
          method: 'PUT',
          condominiumId,
          body: { roleIds },
        }),
      onSuccess: refresh,
      meta: { success: 'Papéis do membro salvos.' },
    }),
    // O resultado (enviado, ambiente sem email ou links demais) aparece na tela de Membros.
    sendPasswordReset: useMutation({
      mutationFn: (membershipId: string) =>
        api<{ delivery: 'SENT' | 'EMAIL_DISABLED' | 'TOO_MANY_REQUESTS' }>(
          `members/${membershipId}/password-reset`,
          { method: 'POST', condominiumId },
        ),
    }),
    setStatus: useMutation({
      mutationFn: ({
        membershipId,
        action,
      }: {
        membershipId: string;
        action: 'suspend' | 'reactivate';
      }) => api<Member>(`members/${membershipId}/${action}`, { method: 'POST', condominiumId }),
      onSuccess: refresh,
      meta: {
        success: ({ action }: { action: 'suspend' | 'reactivate' }) =>
          action === 'suspend' ? 'Membro suspenso.' : 'Membro reativado.',
      },
    }),
  };
}

export interface SpaceException {
  date: string;
  isClosed: boolean;
  startTime?: string;
  endTime?: string;
}

export interface SpaceDetail extends Space, SpaceView {
  exceptions: SpaceException[];
  blocks: { id: string; startAt: string; endAt: string; reason: string }[];
}

export function useSpace(condominiumId: string | undefined, spaceId: string) {
  return useQuery({
    queryKey: ['spaces', condominiumId, 'detail', spaceId],
    enabled: Boolean(condominiumId),
    queryFn: () => api<SpaceDetail>(`spaces/${spaceId}`, { condominiumId }),
  });
}

export function useSpaceActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  // Grade, exceção e bloqueio mudam os horários livres que a reserva oferece.
  const refresh = async () => {
    await client.invalidateQueries({ queryKey: ['spaces', condominiumId] });
    await client.invalidateQueries({ queryKey: ['availability', condominiumId] });
  };
  return {
    create: useMutation({
      mutationFn: (space: NewSpace) =>
        api<{ id: string }>('spaces', { method: 'POST', condominiumId, body: space }),
      onSuccess: refresh,
      meta: { success: 'Espaço criado.' },
    }),
    setStatus: useMutation({
      mutationFn: ({ spaceId, status }: { spaceId: string; status: 'ACTIVE' | 'INACTIVE' }) =>
        api<{ id: string }>(`spaces/${spaceId}`, {
          method: 'PATCH',
          condominiumId,
          body: { status },
        }),
      onSuccess: refresh,
      meta: {
        success: ({ status }: { status: 'ACTIVE' | 'INACTIVE' }) =>
          status === 'ACTIVE' ? 'Espaço reativado.' : 'Espaço desativado.',
      },
    }),
    update: useMutation({
      mutationFn: ({ spaceId, changes }: { spaceId: string; changes: SpaceChanges }) =>
        api<SpaceDetail>(`spaces/${spaceId}`, { method: 'PATCH', condominiumId, body: changes }),
      onSuccess: refresh,
    }),
    replaceSchedule: useMutation({
      mutationFn: ({ spaceId, entries }: { spaceId: string; entries: NewSpace['schedule'] }) =>
        api<SpaceDetail>(`spaces/${spaceId}/schedule`, {
          method: 'POST',
          condominiumId,
          body: { entries },
        }),
      onSuccess: refresh,
    }),
    addException: useMutation({
      mutationFn: ({ spaceId, exception }: { spaceId: string; exception: SpaceException }) =>
        api<SpaceException>(`spaces/${spaceId}/schedule-exceptions`, {
          method: 'POST',
          condominiumId,
          body: exception,
        }),
      onSuccess: refresh,
      meta: { success: 'Exceção salva.' },
    }),
    block: useMutation({
      mutationFn: ({
        spaceId,
        block,
      }: {
        spaceId: string;
        block: { startAt: string; endAt: string; reason: string };
      }) =>
        api<{ id: string }>(`spaces/${spaceId}/block`, {
          method: 'POST',
          condominiumId,
          body: block,
        }),
      onSuccess: refresh,
      meta: { success: 'Período bloqueado.' },
    }),
  };
}

export function useAuditLogs(
  condominiumId: string | undefined,
  resource: string | undefined,
  page: number,
) {
  return useQuery({
    queryKey: ['audit', condominiumId, resource ?? 'all', page],
    enabled: Boolean(condominiumId),
    queryFn: () =>
      api<Page<AuditEntry>>('audit-logs', {
        condominiumId,
        query: { resource, page, limit: 50 },
      }),
  });
}
