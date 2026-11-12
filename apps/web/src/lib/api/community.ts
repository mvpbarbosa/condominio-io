import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';
import type { Communication, Notification, Page } from './types';

export type AudienceScope = 'CONDOMINIUM' | 'BLOCK' | 'UNIT' | 'USERS';

export interface Audience {
  scope: AudienceScope;
  targetId?: string;
}

export interface CommunicationDetail extends Communication {
  audiences: Audience[];
  createdBy: string;
}

export interface CommunicationInput {
  title: string;
  body: string;
  audiences: Audience[];
}

export interface Named {
  id: string;
  name: string;
}

export interface Vehicle {
  id: string;
  unitId: string;
  plate: string;
  model?: string;
  color?: string;
  createdAt: string;
}

export function useCommunications(condominiumId: string | undefined) {
  return useQuery({
    queryKey: ['communications', condominiumId, 'list'],
    enabled: Boolean(condominiumId),
    queryFn: async () =>
      (
        await api<Page<Communication>>('communications', {
          condominiumId,
          query: { sort: 'createdAt:desc', limit: 50 },
        })
      ).data,
  });
}

export function useCommunication(condominiumId: string | undefined, id: string) {
  return useQuery({
    queryKey: ['communications', condominiumId, id],
    enabled: Boolean(condominiumId),
    queryFn: () => api<CommunicationDetail>(`communications/${id}`, { condominiumId }),
  });
}

export function useSaveCommunication(condominiumId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...input }: CommunicationInput & { id?: string }) =>
      id
        ? api<CommunicationDetail>(`communications/${id}`, {
            method: 'PATCH',
            condominiumId,
            body: input,
          })
        : api<CommunicationDetail>('communications', {
            method: 'POST',
            condominiumId,
            body: input,
          }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['communications', condominiumId] }),
    meta: { success: 'Comunicado salvo.' },
  });
}

export interface CommunicationImage {
  id: string;
  contentType: string;
  sizeBytes: number;
  dataUrl: string;
  createdAt: string;
}

export function useCommunicationImages(condominiumId: string | undefined, id: string) {
  return useQuery({
    queryKey: ['communications', condominiumId, id, 'images'],
    enabled: Boolean(condominiumId),
    queryFn: () => api<CommunicationImage[]>(`communications/${id}/images`, { condominiumId }),
  });
}

export function useCommunicationImageActions(condominiumId: string | undefined, id: string) {
  const client = useQueryClient();
  const refresh = () =>
    client.invalidateQueries({ queryKey: ['communications', condominiumId, id, 'images'] });
  return {
    add: useMutation({
      mutationFn: (image: Blob) =>
        api<Omit<CommunicationImage, 'dataUrl'>>(`communications/${id}/images`, {
          method: 'POST',
          condominiumId,
          rawBody: image,
        }),
      onSuccess: refresh,
      meta: { success: 'Imagem anexada.' },
    }),
    remove: useMutation({
      mutationFn: (imageId: string) =>
        api<void>(`communications/${id}/images/${imageId}`, { method: 'DELETE', condominiumId }),
      onSuccess: refresh,
      meta: { success: 'Imagem retirada do rascunho.' },
    }),
  };
}

export function usePublishCommunication(condominiumId: string | undefined) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      api<CommunicationDetail>(`communications/${id}/publish`, { method: 'POST', condominiumId }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['communications', condominiumId] }),
    meta: { success: 'Comunicado publicado. Quem está no público recebe a notificação.' },
  });
}

export function useBlocks(condominiumId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['blocks', condominiumId],
    enabled: Boolean(condominiumId) && enabled,
    queryFn: async () => {
      const blocks = await api<Named[] | Page<Named>>(`condominiums/${condominiumId}/blocks`);
      return Array.isArray(blocks) ? blocks : blocks.data;
    },
  });
}

// Notificação é do usuário, não do condomínio: a lista mostra as de todos os condomínios dele.
export function useNotifications(unreadOnly: boolean) {
  return useQuery({
    queryKey: ['notifications', unreadOnly ? 'unread' : 'all'],
    queryFn: () => api<Page<Notification>>('notifications', { query: { unreadOnly, limit: 50 } }),
  });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ['notifications', 'unread-count'],
    refetchInterval: 60_000,
    queryFn: async () =>
      (await api<Page<Notification>>('notifications', { query: { unreadOnly: true, limit: 1 } }))
        .meta.total,
  });
}

export function useMarkNotifications() {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['notifications'] });
  return {
    markRead: useMutation({
      mutationFn: (id: string) => api<void>(`notifications/${id}/read`, { method: 'POST' }),
      onSuccess: refresh,
    }),
    markAllRead: useMutation({
      mutationFn: () => api<{ updated: number }>('notifications/read-all', { method: 'POST' }),
      onSuccess: refresh,
      meta: { success: 'Todas as notificações foram marcadas como lidas.' },
    }),
  };
}

// Abrir o comunicado pela lista também conta como ler a notificação dele; o sino, o menu e o
// painel recontam juntos. Falhar aqui não atrapalha a leitura, então não há aviso de erro.
export function useMarkResourceRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (resourceId: string) =>
      api<{ updated: number }>('notifications/read-by-resource', {
        method: 'POST',
        body: { resourceId },
      }),
    onSuccess: ({ updated }) => {
      if (updated > 0) void client.invalidateQueries({ queryKey: ['notifications'] });
    },
  });
}

export function useVehicles(condominiumId: string | undefined, unitId: string | undefined) {
  return useQuery({
    queryKey: ['vehicles', condominiumId, unitId],
    enabled: Boolean(condominiumId && unitId),
    queryFn: () => api<Vehicle[]>(`units/${unitId}/vehicles`, { condominiumId }),
  });
}

export function useVehicleActions(condominiumId: string | undefined, unitId: string | undefined) {
  const client = useQueryClient();
  const refresh = () => client.invalidateQueries({ queryKey: ['vehicles', condominiumId, unitId] });
  return {
    register: useMutation({
      mutationFn: (vehicle: { plate: string; model?: string; color?: string }) =>
        api<Vehicle>(`units/${unitId}/vehicles`, { method: 'POST', condominiumId, body: vehicle }),
      onSuccess: refresh,
      meta: { success: 'Veículo cadastrado.' },
    }),
    remove: useMutation({
      mutationFn: (vehicleId: string) =>
        api<void>(`units/${unitId}/vehicles/${vehicleId}`, { method: 'DELETE', condominiumId }),
      onSuccess: refresh,
      meta: { success: 'Veículo removido.' },
    }),
  };
}

// Destino de cada notificação na tela; tipo sem tela própria fica só na lista.
export function notificationHref(notification: Notification): string | undefined {
  if (notification.type === 'communication.published') {
    return `/comunicados/${notification.payload.resourceId}`;
  }
  if (notification.type.startsWith('reservation.')) return '/reservas';
  if (notification.type.startsWith('people.request.')) return '/pedidos';
  return undefined;
}

export type AudienceChoice =
  { kind: 'condominium' } | { kind: 'blocks'; ids: string[] } | { kind: 'units'; ids: string[] };

export function audiencesFrom(choice: AudienceChoice): Audience[] {
  if (choice.kind === 'condominium') return [{ scope: 'CONDOMINIUM' }];
  const scope = choice.kind === 'blocks' ? 'BLOCK' : 'UNIT';
  return choice.ids.map((targetId) => ({ scope, targetId }));
}

export function choiceFrom(audiences: Audience[]): AudienceChoice {
  if (audiences.length === 0 || audiences.some((item) => item.scope === 'CONDOMINIUM')) {
    return { kind: 'condominium' };
  }
  const ids = audiences.map((item) => item.targetId).filter((id): id is string => Boolean(id));
  return audiences[0]?.scope === 'BLOCK' ? { kind: 'blocks', ids } : { kind: 'units', ids };
}
