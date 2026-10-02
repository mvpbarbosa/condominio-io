import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { Password } from '../../../../shared/domain/value-objects/password';
import { CondominiumMembership } from '../../domain/entities/condominium-membership';
import { type Invitation, InvitationStatus } from '../../domain/entities/invitation';
import { RefreshToken } from '../../domain/entities/refresh-token';
import {
  InvitationExpiredError,
  InvitationInvalidError,
  TenantAccessBlockedError,
} from '../../domain/errors';
import { SYSTEM_ROLES } from '../../domain/permissions';
import { invitationIsValid } from '../../domain/specifications/invitation-is-valid.specification';
import type { SessionTokens } from '../dto/session';
import { ACCESS_TOKEN_ISSUER, type AccessTokenIssuer } from '../ports/access-token-issuer';
import { CLOCK, type Clock } from '../ports/clock';
import {
  INVITATION_TOKEN_GENERATOR,
  type InvitationTokenGenerator,
} from '../ports/invitation-token-generator';
import { INVITATION_REPOSITORY, type InvitationRepository } from '../ports/invitation.repository';
import { MEMBERSHIP_REPOSITORY, type MembershipRepository } from '../ports/membership.repository';
import { PASSWORD_HASHER, type PasswordHasher } from '../ports/password-hasher';
import {
  REFRESH_TOKEN_GENERATOR,
  type RefreshTokenGenerator,
} from '../ports/refresh-token-generator';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from '../ports/refresh-token.repository';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports/role.repository';
import { SESSION_OPTIONS, type SessionOptions } from '../ports/session-options';
import { TENANT_ACCESS, type TenantAccess } from '../ports/tenant-access';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';
import { issueSessionTokens, refreshTokenExpiry } from './issue-session';

export interface AcceptInvitationCommand {
  token: string;
  password: string;
}

// Rota pública: o token é a única credencial, então nada aqui revela por que um token falhou
// além de inválido ou expirado.
@Injectable()
export class AcceptInvitationUseCase {
  constructor(
    @Inject(INVITATION_REPOSITORY) private readonly invitations: InvitationRepository,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(MEMBERSHIP_REPOSITORY) private readonly memberships: MembershipRepository,
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    @Inject(ACCESS_TOKEN_ISSUER) private readonly accessTokens: AccessTokenIssuer,
    @Inject(REFRESH_TOKEN_GENERATOR) private readonly refreshTokenGenerator: RefreshTokenGenerator,
    @Inject(INVITATION_TOKEN_GENERATOR) private readonly invitationTokens: InvitationTokenGenerator,
    @Inject(SESSION_OPTIONS) private readonly options: SessionOptions,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(TENANT_ACCESS) private readonly tenants: TenantAccess,
  ) {}

  async execute(command: AcceptInvitationCommand): Promise<SessionTokens> {
    const password = Password.create(command.password);
    const now = this.clock.now();
    const invitation = await this.loadUsableInvitation(command.token, now);
    if (!(await this.tenants.isActive(invitation.tenantId))) {
      throw new TenantAccessBlockedError();
    }

    const user = await this.users.findByPersonId(invitation.personId);
    if (!user) {
      throw new InvitationInvalidError();
    }

    const passwordHash = await this.passwords.hash(password.value);
    user.activate(passwordHash);
    user.recordLogin(now);

    const membership = await this.resolveMembership(
      user.id,
      invitation.condominiumId,
      invitation.roleId,
    );
    invitation.accept(now);

    const generated = this.refreshTokenGenerator.generate();
    const refreshToken = RefreshToken.issue({
      userId: user.id,
      tokenHash: generated.tokenHash,
      expiresAt: refreshTokenExpiry(now, this.options.refreshTokenTtlDays),
      createdAt: now,
    });

    await this.transaction.run(async () => {
      await this.users.save(user);
      await this.memberships.save(membership);
      await this.invitations.save(invitation);
      await this.refreshTokens.save(refreshToken);
    });

    await this.events.publishAll([
      ...invitation.pullDomainEvents(),
      ...membership.pullDomainEvents(),
    ]);

    return issueSessionTokens(
      {
        accessTokens: this.accessTokens,
        refreshTokenGenerator: this.refreshTokenGenerator,
        options: this.options,
      },
      {
        userId: user.id,
        tenantId: user.tenantId,
        refreshToken,
        rawRefreshToken: generated.token,
      },
    );
  }

  private async loadUsableInvitation(token: string, now: Date): Promise<Invitation> {
    const invitation = await this.invitations.findByTokenHash(this.invitationTokens.hash(token));
    if (!invitation) {
      throw new InvitationInvalidError();
    }
    if (invitationIsValid(invitation, now)) {
      return invitation;
    }

    // Convite vencido fica registrado como EXPIRED em vez de continuar PENDING para sempre.
    if (invitation.status === InvitationStatus.Pending) {
      invitation.expire();
      await this.invitations.save(invitation);
      throw new InvitationExpiredError();
    }
    throw new InvitationInvalidError();
  }

  private async resolveMembership(
    userId: string,
    condominiumId: string,
    roleId: string | undefined,
  ): Promise<CondominiumMembership> {
    const existing = await this.memberships.findForUserAndCondominium(userId, condominiumId);
    if (existing) {
      if (!existing.isActive) existing.reactivate();
      if (roleId) existing.assignRole(roleId);
      return existing;
    }

    // Convite sem papel entra como morador; quem tem role.manage ajusta depois (ADR-0020).
    const granted =
      roleId ??
      (await this.roles.findByNameForCondominium(condominiumId, SYSTEM_ROLES.morador))?.id;
    return CondominiumMembership.create({
      userId,
      condominiumId,
      roleIds: granted ? [granted] : [],
    });
  }
}
