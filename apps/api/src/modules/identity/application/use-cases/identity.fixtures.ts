import { Email } from '../../../../shared/domain/value-objects/email';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import {
  CondominiumMembership,
  MembershipStatus,
} from '../../domain/entities/condominium-membership';
import { Person } from '../../domain/entities/person';
import type { RefreshToken } from '../../domain/entities/refresh-token';
import type { Role } from '../../domain/entities/role';
import { User, UserStatus } from '../../domain/entities/user';
import type { PermissionKey } from '../../domain/permissions';
import type { AccessTokenClaims, AccessTokenIssuer } from '../ports/access-token-issuer';
import type { Clock } from '../ports/clock';
import type { HolderExclusion, MembershipRepository } from '../ports/membership.repository';
import type { PasswordHasher } from '../ports/password-hasher';
import type { PersonRepository } from '../ports/person.repository';
import type {
  GeneratedRefreshToken,
  RefreshTokenGenerator,
} from '../ports/refresh-token-generator';
import type { RefreshTokenRepository } from '../ports/refresh-token.repository';
import type { SessionOptions } from '../ports/session-options';
import type { TenantAccess } from '../ports/tenant-access';
import type { UserRepository } from '../ports/user.repository';

export const SESSION_TEST_OPTIONS: SessionOptions = {
  accessTokenTtlSeconds: 900,
  refreshTokenTtlDays: 30,
};

export class FixedClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return this.current;
  }

  set(at: Date): void {
    this.current = at;
  }
}

export class FakePasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> {
    return Promise.resolve(`hashed:${plain}`);
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return Promise.resolve(hash === `hashed:${plain}`);
  }
}

export class FakeAccessTokenIssuer implements AccessTokenIssuer {
  issue(claims: AccessTokenClaims): Promise<string> {
    return Promise.resolve(`access:${claims.sub}:${claims.tenantId}`);
  }

  verify(token: string): Promise<AccessTokenClaims> {
    const [, sub, tenantId] = token.split(':');
    return Promise.resolve({ sub, tenantId });
  }
}

export class SequentialRefreshTokenGenerator implements RefreshTokenGenerator {
  private counter = 0;

  generate(): GeneratedRefreshToken {
    this.counter += 1;
    const token = `raw-token-${this.counter}`;
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return `hash:${token}`;
  }
}

export class InMemoryUserRepository implements UserRepository {
  readonly saved: User[] = [];
  private readonly byId = new Map<string, User>();

  constructor(users: User[] = []) {
    for (const user of users) this.byId.set(user.id, user);
  }

  findByIdForTenant(id: string, tenantId: string): Promise<User | null> {
    const user = this.byId.get(id);
    return Promise.resolve(user && user.tenantId === tenantId ? user : null);
  }

  findByEmail(email: string): Promise<User | null> {
    const found = [...this.byId.values()].find((user) => user.email.value === email);
    return Promise.resolve(found ?? null);
  }

  findByIdForSession(id: string): Promise<User | null> {
    return Promise.resolve(this.byId.get(id) ?? null);
  }

  findByPersonId(personId: string): Promise<User | null> {
    const found = [...this.byId.values()].find((user) => user.personId === personId);
    return Promise.resolve(found ?? null);
  }

  save(user: User): Promise<void> {
    this.byId.set(user.id, user);
    this.saved.push(user);
    return Promise.resolve();
  }
}

export class InMemoryPersonRepository implements PersonRepository {
  readonly saved: Person[] = [];
  private readonly byId = new Map<string, Person>();
  private readonly byCpfHash = new Map<string, Person>();

  constructor(people: Person[] = []) {
    for (const person of people) this.byId.set(person.id, person);
  }

  findByIdForTenant(id: string, tenantId: string): Promise<Person | null> {
    const person = this.byId.get(id);
    return Promise.resolve(person && person.tenantId === tenantId ? person : null);
  }

  registerCpfHash(cpfHash: string, person: Person): void {
    this.byCpfHash.set(cpfHash, person);
    this.byId.set(person.id, person);
  }

  findByCpfHashForTenant(cpfHash: string, tenantId: string): Promise<Person | null> {
    const person = this.byCpfHash.get(cpfHash);
    return Promise.resolve(person && person.tenantId === tenantId ? person : null);
  }

  save(person: Person): Promise<void> {
    this.byId.set(person.id, person);
    this.saved.push(person);
    return Promise.resolve();
  }
}

// Sem tabela de usuários aqui: o status do usuário na contagem é coberto na integração.
export class InMemoryMembershipRepository implements MembershipRepository {
  readonly locks: string[] = [];

  constructor(
    private readonly memberships: CondominiumMembership[] = [],
    private readonly roles: Role[] = [],
  ) {}

  findActiveByUser(userId: string): Promise<CondominiumMembership[]> {
    return Promise.resolve(
      this.memberships.filter((membership) => membership.userId === userId && membership.isActive),
    );
  }

  findForUserAndCondominium(
    userId: string,
    condominiumId: string,
  ): Promise<CondominiumMembership | null> {
    const found = this.memberships.find(
      (membership) => membership.userId === userId && membership.condominiumId === condominiumId,
    );
    return Promise.resolve(found ?? null);
  }

  findByIdForCondominium(id: string, condominiumId: string): Promise<CondominiumMembership | null> {
    const found = this.memberships.find(
      (membership) => membership.id === id && membership.condominiumId === condominiumId,
    );
    return Promise.resolve(found ?? null);
  }

  countActiveWithPermission(
    condominiumId: string,
    permission: PermissionKey,
    excluding: HolderExclusion = {},
  ): Promise<number> {
    const holds = (roleId: string) =>
      roleId !== excluding.roleId &&
      this.roles.some((role) => role.id === roleId && role.permissionKeys.includes(permission));
    return Promise.resolve(
      this.memberships.filter(
        (membership) =>
          membership.condominiumId === condominiumId &&
          membership.isActive &&
          membership.id !== excluding.membershipId &&
          membership.roleIds.some(holds),
      ).length,
    );
  }

  lockAdministration(condominiumId: string): Promise<void> {
    this.locks.push(condominiumId);
    return Promise.resolve();
  }

  save(membership: CondominiumMembership): Promise<void> {
    const index = this.memberships.findIndex((existing) => existing.id === membership.id);
    if (index >= 0) this.memberships[index] = membership;
    else this.memberships.push(membership);
    return Promise.resolve();
  }
}

export class InMemoryRefreshTokenRepository implements RefreshTokenRepository {
  readonly tokens: RefreshToken[] = [];
  revokedFamilies: string[] = [];

  findByHash(tokenHash: string): Promise<RefreshToken | null> {
    return Promise.resolve(this.tokens.find((token) => token.tokenHash === tokenHash) ?? null);
  }

  save(token: RefreshToken): Promise<void> {
    this.tokens.push(token);
    return Promise.resolve();
  }

  saveRotation(previous: RefreshToken, next: RefreshToken): Promise<void> {
    if (!this.tokens.includes(previous)) this.tokens.push(previous);
    this.tokens.push(next);
    return Promise.resolve();
  }

  revokeFamily(familyId: string, at: Date): Promise<void> {
    this.revokedFamilies.push(familyId);
    for (const token of this.tokens) {
      if (token.familyId === familyId) token.revoke(at);
    }
    return Promise.resolve();
  }

  revokeAllForUser(userId: string, at: Date): Promise<void> {
    for (const token of this.tokens) {
      if (token.userId === userId) token.revoke(at);
    }
    return Promise.resolve();
  }
}

export interface ActiveUserOverrides {
  id?: string;
  tenantId?: string;
  personId?: string;
  email?: string;
  password?: string;
}

export function activeUser(overrides: ActiveUserOverrides = {}): User {
  const user = User.invite({
    id: overrides.id ?? 'user-1',
    tenantId: overrides.tenantId ?? 'tenant-1',
    personId: overrides.personId ?? 'person-1',
    email: Email.create(overrides.email ?? 'morador@condominio.io'),
  });
  user.activate(`hashed:${overrides.password ?? 'senha-valida'}`);
  return user;
}

export function invitedUser(): User {
  return User.invite({
    id: 'user-invited',
    tenantId: 'tenant-1',
    personId: 'person-2',
    email: Email.create('convidado@condominio.io'),
  });
}

export function samplePerson(): Person {
  return Person.restore('person-1', {
    tenantId: 'tenant-1',
    fullName: 'Maria da Silva',
    phone: Phone.create('(11) 98765-4321'),
    cpfLast4: '4725',
  });
}

export function sampleMembership(): CondominiumMembership {
  return CondominiumMembership.restore('membership-1', {
    userId: 'user-1',
    condominiumId: 'cond-1',
    status: MembershipStatus.Active,
    roleIds: ['role-sindico'],
  });
}

export const USER_STATUS = UserStatus;

export class FakeTenantAccess implements TenantAccess {
  constructor(
    private readonly blocked: string[] = [],
    private readonly condominiums: Record<string, string> = {},
  ) {}

  isActive(tenantId: string): Promise<boolean> {
    return Promise.resolve(!this.blocked.includes(tenantId));
  }

  tenantOfCondominium(condominiumId: string): Promise<string | null> {
    return Promise.resolve(this.condominiums[condominiumId] ?? null);
  }
}
