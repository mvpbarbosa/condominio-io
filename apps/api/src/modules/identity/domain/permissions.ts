// Catálogo de permissões derivado das rotas de docs/04. É a fonte de verdade: o seed cria as
// linhas de Permission a partir daqui, e os guards só aceitam chaves desta lista.
export const PERMISSIONS = {
  identityInvite: 'identity.invite',
  roleManage: 'role.manage',
  condominiumManage: 'condominium.manage',
  unitRead: 'unit.read',
  residentCreate: 'resident.create',
  residentRead: 'resident.read',
  residentUpdate: 'resident.update',
  requestReview: 'request.review',
  vehicleCreate: 'vehicle.create',
  vehicleRead: 'vehicle.read',
  spaceCreate: 'space.create',
  spaceUpdate: 'space.update',
  spaceBlock: 'space.block',
  spaceRead: 'space.read',
  reservationRead: 'reservation.read',
  reservationCreate: 'reservation.create',
  reservationApprove: 'reservation.approve',
  reservationReject: 'reservation.reject',
  reservationCancel: 'reservation.cancel',
  communicationCreate: 'communication.create',
  communicationPublish: 'communication.publish',
  auditRead: 'audit.read',
  platformTenantManage: 'platform.tenant.manage',
  platformPlanManage: 'platform.plan.manage',
} as const;

export type PermissionKey = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSION_KEYS: PermissionKey[] = Object.values(PERMISSIONS);

// Permissões de plataforma não pertencem a condomínio: vivem em role global (RN-071/072).
export const PLATFORM_PERMISSION_KEYS: PermissionKey[] = [
  PERMISSIONS.platformTenantManage,
  PERMISSIONS.platformPlanManage,
];

export const CONDOMINIUM_PERMISSION_KEYS: PermissionKey[] = ALL_PERMISSION_KEYS.filter(
  (key) => !PLATFORM_PERMISSION_KEYS.includes(key),
);

export const SYSTEM_ROLES = {
  platformAdmin: 'platform-admin',
  sindico: 'sindico',
  administrador: 'administrador',
  morador: 'morador',
} as const;

export type SystemRoleName = (typeof SYSTEM_ROLES)[keyof typeof SYSTEM_ROLES];

// RN-062: síndico e administrador não são equivalentes. O síndico responde pelo condomínio
// (configuração, papéis e auditoria); o administrador cuida da operação do dia a dia.
export const DEFAULT_CONDOMINIUM_ROLES: Record<
  Exclude<SystemRoleName, 'platform-admin'>,
  PermissionKey[]
> = {
  [SYSTEM_ROLES.sindico]: CONDOMINIUM_PERMISSION_KEYS,
  [SYSTEM_ROLES.administrador]: [
    PERMISSIONS.identityInvite,
    PERMISSIONS.unitRead,
    PERMISSIONS.residentCreate,
    PERMISSIONS.residentRead,
    PERMISSIONS.residentUpdate,
    PERMISSIONS.requestReview,
    PERMISSIONS.vehicleCreate,
    PERMISSIONS.vehicleRead,
    PERMISSIONS.spaceCreate,
    PERMISSIONS.spaceUpdate,
    PERMISSIONS.spaceBlock,
    PERMISSIONS.spaceRead,
    PERMISSIONS.reservationRead,
    PERMISSIONS.reservationApprove,
    PERMISSIONS.reservationReject,
    PERMISSIONS.reservationCancel,
    PERMISSIONS.communicationCreate,
    PERMISSIONS.communicationPublish,
  ],
  [SYSTEM_ROLES.morador]: [
    PERMISSIONS.unitRead,
    PERMISSIONS.residentRead,
    PERMISSIONS.vehicleCreate,
    PERMISSIONS.vehicleRead,
    PERMISSIONS.spaceRead,
    PERMISSIONS.reservationRead,
    PERMISSIONS.reservationCreate,
    PERMISSIONS.reservationCancel,
  ],
};

export const PLATFORM_ADMIN_ROLE = {
  name: SYSTEM_ROLES.platformAdmin,
  permissions: PLATFORM_PERMISSION_KEYS,
};
