import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { EnvironmentVariables } from '../../core/config/env.validation';
import { ACCESS_TOKEN_ISSUER } from './application/ports/access-token-issuer';
import { AUTHORIZATION_REPOSITORY } from './application/ports/authorization.repository';
import { CLOCK } from './application/ports/clock';
import { APP_LINKS, type AppLinks } from './application/ports/app-links';
import { INVITATION_OPTIONS, type InvitationOptions } from './application/ports/invitation-options';
import { INVITATION_TOKEN_GENERATOR } from './application/ports/invitation-token-generator';
import { INVITATION_REPOSITORY } from './application/ports/invitation.repository';
import { MEMBER_DIRECTORY } from './application/ports/member-directory';
import { CPF_HASHER } from './application/ports/cpf-hasher';
import { MEMBERSHIP_REPOSITORY } from './application/ports/membership.repository';
import { PASSWORD_HASHER } from './application/ports/password-hasher';
import { PERSON_REPOSITORY } from './application/ports/person.repository';
import {
  PASSWORD_RESET_OPTIONS,
  type PasswordResetOptions,
} from './application/ports/password-reset-options';
import { PASSWORD_RESET_TOKEN_GENERATOR } from './application/ports/password-reset-token-generator';
import { PASSWORD_RESET_REPOSITORY } from './application/ports/password-reset.repository';
import { REFRESH_TOKEN_GENERATOR } from './application/ports/refresh-token-generator';
import { REFRESH_TOKEN_REPOSITORY } from './application/ports/refresh-token.repository';
import { ROLE_REPOSITORY } from './application/ports/role.repository';
import { SESSION_OPTIONS, type SessionOptions } from './application/ports/session-options';
import { TENANT_ACCESS } from './application/ports/tenant-access';
import { USER_REPOSITORY } from './application/ports/user.repository';
import { AcceptInvitationUseCase } from './application/use-cases/accept-invitation.use-case';
import { CreateInvitationUseCase } from './application/use-cases/create-invitation.use-case';
import {
  PasswordResetIssuer,
  RequestPasswordResetUseCase,
} from './application/use-cases/request-password-reset.use-case';
import { SendMemberPasswordResetUseCase } from './application/use-cases/send-member-password-reset.use-case';
import { ResetPasswordUseCase } from './application/use-cases/reset-password.use-case';
import { CreateRoleUseCase } from './application/use-cases/create-role.use-case';
import { ListInvitationsUseCase } from './application/use-cases/list-invitations.use-case';
import { ChangePasswordUseCase } from './application/use-cases/change-password.use-case';
import { GetMeUseCase } from './application/use-cases/get-me.use-case';
import { InviteCondominiumManagerUseCase } from './application/use-cases/invite-condominium-manager.use-case';
import { ListRolesUseCase } from './application/use-cases/list-roles.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import {
  ListMembersUseCase,
  ReactivateMemberUseCase,
  ReplaceMemberRolesUseCase,
  SuspendMemberUseCase,
} from './application/use-cases/manage-members.use-cases';
import { RefreshSessionUseCase } from './application/use-cases/refresh-session.use-case';
import { UpdateRolePermissionsUseCase } from './application/use-cases/update-role-permissions.use-case';
import { Argon2PasswordHasher } from './infrastructure/crypto/argon2-password-hasher';
import { HmacCpfHasher } from './infrastructure/crypto/hmac-cpf-hasher';
import { JwtAccessTokenIssuer } from './infrastructure/crypto/jwt-access-token-issuer';
import { RandomOpaqueTokenGenerator } from './infrastructure/crypto/random-opaque-token-generator';
import { PrismaInvitationRepository } from './infrastructure/prisma/prisma-invitation.repository';
import { PrismaMemberDirectory } from './infrastructure/prisma/prisma-member.directory';
import { PrismaAuthorizationRepository } from './infrastructure/prisma/prisma-authorization.repository';
import { PrismaMembershipRepository } from './infrastructure/prisma/prisma-membership.repository';
import { PrismaPersonRepository } from './infrastructure/prisma/prisma-person.repository';
import { PrismaRefreshTokenRepository } from './infrastructure/prisma/prisma-refresh-token.repository';
import { PrismaRoleRepository } from './infrastructure/prisma/prisma-role.repository';
import { PrismaTenantAccess } from './infrastructure/prisma/prisma-tenant-access';
import { PrismaUserRepository } from './infrastructure/prisma/prisma-user.repository';
import { SystemClock } from './infrastructure/system-clock';
import { AuthController } from './presentation/controllers/auth.controller';
import { InvitationsController } from './presentation/controllers/invitations.controller';
import { MeController } from './presentation/controllers/me.controller';
import { MembersController } from './presentation/controllers/members.controller';
import { PlatformInvitationsController } from './presentation/controllers/platform-invitations.controller';
import { RolesController } from './presentation/controllers/roles.controller';
import { PrismaPasswordResetRepository } from './infrastructure/prisma/prisma-password-reset.repository';
import { CondominiumContextGuard } from './presentation/guards/condominium-context.guard';
import { JwtAuthGuard } from './presentation/guards/jwt-auth.guard';
import { PermissionsGuard } from './presentation/guards/permissions.guard';
import { PlatformPermissionsGuard } from './presentation/guards/platform-permissions.guard';

@Module({
  imports: [JwtModule.register({})],
  controllers: [
    AuthController,
    InvitationsController,
    MeController,
    MembersController,
    PlatformInvitationsController,
    RolesController,
  ],
  providers: [
    LoginUseCase,
    RefreshSessionUseCase,
    LogoutUseCase,
    GetMeUseCase,
    ChangePasswordUseCase,
    PasswordResetIssuer,
    RequestPasswordResetUseCase,
    SendMemberPasswordResetUseCase,
    ResetPasswordUseCase,
    CreateRoleUseCase,
    UpdateRolePermissionsUseCase,
    ListRolesUseCase,
    CreateInvitationUseCase,
    AcceptInvitationUseCase,
    ListInvitationsUseCase,
    InviteCondominiumManagerUseCase,
    ListMembersUseCase,
    ReplaceMemberRolesUseCase,
    SuspendMemberUseCase,
    ReactivateMemberUseCase,
    JwtAuthGuard,
    CondominiumContextGuard,
    PermissionsGuard,
    PlatformPermissionsGuard,
    { provide: PERSON_REPOSITORY, useClass: PrismaPersonRepository },
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    { provide: MEMBERSHIP_REPOSITORY, useClass: PrismaMembershipRepository },
    { provide: REFRESH_TOKEN_REPOSITORY, useClass: PrismaRefreshTokenRepository },
    { provide: PASSWORD_RESET_REPOSITORY, useClass: PrismaPasswordResetRepository },
    { provide: ROLE_REPOSITORY, useClass: PrismaRoleRepository },
    { provide: INVITATION_REPOSITORY, useClass: PrismaInvitationRepository },
    { provide: MEMBER_DIRECTORY, useClass: PrismaMemberDirectory },
    { provide: AUTHORIZATION_REPOSITORY, useClass: PrismaAuthorizationRepository },
    { provide: TENANT_ACCESS, useClass: PrismaTenantAccess },
    { provide: CPF_HASHER, useClass: HmacCpfHasher },
    { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
    { provide: ACCESS_TOKEN_ISSUER, useClass: JwtAccessTokenIssuer },
    { provide: REFRESH_TOKEN_GENERATOR, useClass: RandomOpaqueTokenGenerator },
    { provide: INVITATION_TOKEN_GENERATOR, useClass: RandomOpaqueTokenGenerator },
    { provide: PASSWORD_RESET_TOKEN_GENERATOR, useClass: RandomOpaqueTokenGenerator },
    { provide: CLOCK, useClass: SystemClock },
    {
      provide: SESSION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): SessionOptions => ({
        accessTokenTtlSeconds: config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true }),
        refreshTokenTtlDays: config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }),
      }),
    },
    {
      provide: INVITATION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): InvitationOptions => ({
        ttlHours: config.get('INVITATION_TTL_HOURS', { infer: true }),
      }),
    },
    {
      provide: PASSWORD_RESET_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): PasswordResetOptions => ({
        ttlMinutes: config.get('PASSWORD_RESET_TTL_MINUTES', { infer: true }),
      }),
    },
    {
      provide: APP_LINKS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): AppLinks => {
        const base = config.get('APP_URL', { infer: true }).replace(/\/+$/, '');
        return {
          invitation: (token) => `${base}/convite/${encodeURIComponent(token)}`,
          passwordReset: (token) => `${base}/redefinir-senha/${encodeURIComponent(token)}`,
        };
      },
    },
  ],
  // Outros módulos protegem suas rotas com estes guards e leem o contexto do condomínio.
  exports: [
    CPF_HASHER,
    CLOCK,
    ACCESS_TOKEN_ISSUER,
    AUTHORIZATION_REPOSITORY,
    ROLE_REPOSITORY,
    PERSON_REPOSITORY,
    USER_REPOSITORY,
    JwtAuthGuard,
    CondominiumContextGuard,
    PermissionsGuard,
    PlatformPermissionsGuard,
  ],
})
export class IdentityModule {}
