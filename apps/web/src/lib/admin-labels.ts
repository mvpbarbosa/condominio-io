const ROLE_LABELS: Record<string, string> = {
  sindico: 'Síndico',
  administrador: 'Administrador',
  morador: 'Morador',
};

export function roleLabel(name: string): string {
  return ROLE_LABELS[name] ?? name;
}

export const PERMISSION_GROUPS: { title: string; permissions: [string, string][] }[] = [
  {
    title: 'Acesso',
    permissions: [
      ['identity.invite', 'Convidar pessoas'],
      ['role.manage', 'Gerir papéis e membros'],
      ['audit.read', 'Ver a auditoria'],
    ],
  },
  {
    title: 'Condomínio e moradores',
    permissions: [
      ['condominium.manage', 'Gerir blocos, unidades e vagas'],
      ['unit.read', 'Ver unidades'],
      ['resident.create', 'Cadastrar moradores'],
      ['resident.read', 'Ver moradores'],
      ['resident.update', 'Alterar vínculos de moradores'],
      ['request.review', 'Analisar pedidos de alteração'],
      ['vehicle.create', 'Cadastrar veículos'],
      ['vehicle.read', 'Ver veículos'],
    ],
  },
  {
    title: 'Espaços e reservas',
    permissions: [
      ['space.read', 'Ver espaços'],
      ['space.create', 'Criar espaços'],
      ['space.update', 'Alterar espaços'],
      ['space.block', 'Bloquear espaços'],
      ['reservation.read', 'Ver reservas'],
      ['reservation.create', 'Reservar'],
      ['reservation.approve', 'Aprovar reservas'],
      ['reservation.reject', 'Recusar reservas'],
      ['reservation.cancel', 'Cancelar reservas'],
    ],
  },
  {
    title: 'Comunicados',
    permissions: [
      ['communication.create', 'Escrever comunicados'],
      ['communication.publish', 'Publicar comunicados'],
    ],
  },
];

const AUDIT_ACTIONS: Record<string, string> = {
  'reservation.created': 'Reserva criada',
  'reservation.approved': 'Reserva aprovada',
  'reservation.rejected': 'Reserva recusada',
  'reservation.cancelled': 'Reserva cancelada',
  'reservation.expired': 'Reserva expirada',
  'identity.invitation.accepted': 'Convite aceito',
  'identity.role.permissions-changed': 'Permissões do papel alteradas',
  'identity.membership.roles-changed': 'Papéis do membro alterados',
  'identity.membership.suspended': 'Membro suspenso',
  'identity.membership.reactivated': 'Membro reativado',
  'people.request.reviewed': 'Pedido analisado',
  'people.person-unit.linked': 'Vínculo com unidade aberto',
  'people.person-unit.unlinked': 'Vínculo com unidade encerrado',
  'communication.published': 'Comunicado publicado',
  'condominium.unit.deleted': 'Unidade excluída',
  'identity.membership.password-reset-sent': 'Link de nova senha enviado',
  'parking.space.created': 'Vaga criada',
  'parking.space.assigned': 'Vaga ligada a unidade',
  'parking.vehicle.registered': 'Veículo cadastrado',
  'parking.vehicle.removed': 'Veículo removido',
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTIONS[action] ?? action;
}

export const AUDIT_RESOURCES = [
  { value: 'reservation', label: 'Reservas' },
  { value: 'membership', label: 'Membros' },
  { value: 'role', label: 'Papéis' },
  { value: 'invitation', label: 'Convites' },
  { value: 'person-unit', label: 'Vínculos com unidades' },
  { value: 'request', label: 'Pedidos' },
  { value: 'communication', label: 'Comunicados' },
  { value: 'unit', label: 'Unidades' },
  { value: 'parking-space', label: 'Vagas' },
  { value: 'vehicle', label: 'Veículos' },
];

// O token só volta na criação do convite; o link é o que quem convidou repassa à pessoa.
export function invitationLink(origin: string, token: string): string {
  return `${origin}/convite/${encodeURIComponent(token)}`;
}
