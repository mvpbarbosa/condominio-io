import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NewSpace } from '@/lib/space-form';
import { api } from './client';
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
    }),
    replacePermissions: useMutation({
      mutationFn: ({ roleId, permissionKeys }: { roleId: string; permissionKeys: string[] }) =>
        api<Role>(`roles/${roleId}/permissions`, {
          method: 'PATCH',
          condominiumId,
          body: { permissionKeys },
        }),
      onSuccess: refresh,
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
    mutationFn: (input: { fullName: string; email: string; cpf?: string; roleId?: string }) =>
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
    }),
  };
}

export function useSpaceActions(condominiumId: string | undefined) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['spaces', condominiumId] });
  return {
    create: useMutation({
      mutationFn: (space: NewSpace) =>
        api<{ id: string }>('spaces', { method: 'POST', condominiumId, body: space }),
      onSuccess: refresh,
    }),
    setStatus: useMutation({
      mutationFn: ({ spaceId, status }: { spaceId: string; status: 'ACTIVE' | 'INACTIVE' }) =>
        api<{ id: string }>(`spaces/${spaceId}`, {
          method: 'PATCH',
          condominiumId,
          body: { status },
        }),
      onSuccess: refresh,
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
