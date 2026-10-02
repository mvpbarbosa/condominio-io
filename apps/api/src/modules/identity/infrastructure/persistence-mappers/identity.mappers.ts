import { Email } from '../../../../shared/domain/value-objects/email';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import {
  CondominiumMembership,
  MembershipStatus,
} from '../../domain/entities/condominium-membership';
import { Invitation, InvitationChannel, InvitationStatus } from '../../domain/entities/invitation';
import { Person } from '../../domain/entities/person';
import { RefreshToken } from '../../domain/entities/refresh-token';
import { User, UserStatus } from '../../domain/entities/user';

export interface PersonRow {
  id: string;
  tenantId: string;
  fullName: string;
  birthDate: Date | null;
  phone: string | null;
  cpfLast4: string | null;
}

export interface UserRow {
  id: string;
  tenantId: string;
  personId: string;
  email: string;
  passwordHash: string | null;
  status: string;
  lastLoginAt: Date | null;
}

export interface MembershipRow {
  id: string;
  userId: string;
  condominiumId: string;
  status: string;
  roles: { roleId: string }[];
}

export interface RefreshTokenRow {
  id: string;
  userId: string;
  familyId: string;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
  revokedAt: Date | null;
  replacedByTokenId: string | null;
}

export function toPerson(row: PersonRow): Person {
  return Person.restore(row.id, {
    tenantId: row.tenantId,
    fullName: row.fullName,
    birthDate: row.birthDate ?? undefined,
    phone: row.phone ? Phone.create(row.phone) : undefined,
    cpfLast4: row.cpfLast4 ?? undefined,
  });
}

export function toUser(row: UserRow): User {
  return User.restore(row.id, {
    tenantId: row.tenantId,
    personId: row.personId,
    email: Email.create(row.email),
    status: row.status as UserStatus,
    passwordHash: row.passwordHash ?? undefined,
    lastLoginAt: row.lastLoginAt ?? undefined,
  });
}

export function toMembership(row: MembershipRow): CondominiumMembership {
  return CondominiumMembership.restore(row.id, {
    userId: row.userId,
    condominiumId: row.condominiumId,
    status: row.status as MembershipStatus,
    roleIds: row.roles.map((role) => role.roleId),
  });
}

export function toRefreshToken(row: RefreshTokenRow): RefreshToken {
  return RefreshToken.restore(row.id, {
    userId: row.userId,
    familyId: row.familyId,
    tokenHash: row.tokenHash,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    revokedAt: row.revokedAt ?? undefined,
    replacedByTokenId: row.replacedByTokenId ?? undefined,
  });
}

export interface InvitationRow {
  id: string;
  tenantId: string;
  condominiumId: string;
  personId: string;
  channel: string;
  destination: string;
  tokenHash: string;
  status: string;
  context: string;
  roleId: string | null;
  expiresAt: Date;
  createdAt: Date;
  usedAt: Date | null;
}

export function toInvitation(row: InvitationRow): Invitation {
  return Invitation.restore(row.id, {
    tenantId: row.tenantId,
    condominiumId: row.condominiumId,
    personId: row.personId,
    channel: row.channel as InvitationChannel,
    destination: row.destination,
    tokenHash: row.tokenHash,
    status: row.status as InvitationStatus,
    context: row.context,
    roleId: row.roleId ?? undefined,
    expiresAt: row.expiresAt,
    createdAt: row.createdAt,
    usedAt: row.usedAt ?? undefined,
  });
}
