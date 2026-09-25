import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import type { EnvironmentVariables } from '../../core/config/env.validation';
import { ACCESS_TOKEN_ISSUER } from './application/ports/access-token-issuer';
import { CLOCK } from './application/ports/clock';
import { CPF_HASHER } from './application/ports/cpf-hasher';
import { MEMBERSHIP_REPOSITORY } from './application/ports/membership.repository';
import { PASSWORD_HASHER } from './application/ports/password-hasher';
import { PERSON_REPOSITORY } from './application/ports/person.repository';
import { REFRESH_TOKEN_GENERATOR } from './application/ports/refresh-token-generator';
import { REFRESH_TOKEN_REPOSITORY } from './application/ports/refresh-token.repository';
import { SESSION_OPTIONS, type SessionOptions } from './application/ports/session-options';
import { USER_REPOSITORY } from './application/ports/user.repository';
import { GetMeUseCase } from './application/use-cases/get-me.use-case';
import { LoginUseCase } from './application/use-cases/login.use-case';
import { LogoutUseCase } from './application/use-cases/logout.use-case';
import { RefreshSessionUseCase } from './application/use-cases/refresh-session.use-case';
import { Argon2PasswordHasher } from './infrastructure/crypto/argon2-password-hasher';
import { HmacCpfHasher } from './infrastructure/crypto/hmac-cpf-hasher';
import { JwtAccessTokenIssuer } from './infrastructure/crypto/jwt-access-token-issuer';
import { RandomRefreshTokenGenerator } from './infrastructure/crypto/random-refresh-token-generator';
import { PrismaMembershipRepository } from './infrastructure/prisma/prisma-membership.repository';
import { PrismaPersonRepository } from './infrastructure/prisma/prisma-person.repository';
import { PrismaRefreshTokenRepository } from './infrastructure/prisma/prisma-refresh-token.repository';
import { PrismaUserRepository } from './infrastructure/prisma/prisma-user.repository';
import { SystemClock } from './infrastructure/system-clock';
import { AuthController } from './presentation/controllers/auth.controller';
import { MeController } from './presentation/controllers/me.controller';
import { JwtAuthGuard } from './presentation/guards/jwt-auth.guard';

@Module({
  imports: [JwtModule.register({})],
  controllers: [AuthController, MeController],
  providers: [
    LoginUseCase,
    RefreshSessionUseCase,
    LogoutUseCase,
    GetMeUseCase,
    JwtAuthGuard,
    { provide: PERSON_REPOSITORY, useClass: PrismaPersonRepository },
    { provide: USER_REPOSITORY, useClass: PrismaUserRepository },
    { provide: MEMBERSHIP_REPOSITORY, useClass: PrismaMembershipRepository },
    { provide: REFRESH_TOKEN_REPOSITORY, useClass: PrismaRefreshTokenRepository },
    { provide: CPF_HASHER, useClass: HmacCpfHasher },
    { provide: PASSWORD_HASHER, useClass: Argon2PasswordHasher },
    { provide: ACCESS_TOKEN_ISSUER, useClass: JwtAccessTokenIssuer },
    { provide: REFRESH_TOKEN_GENERATOR, useClass: RandomRefreshTokenGenerator },
    { provide: CLOCK, useClass: SystemClock },
    {
      provide: SESSION_OPTIONS,
      inject: [ConfigService],
      useFactory: (config: ConfigService<EnvironmentVariables, true>): SessionOptions => ({
        accessTokenTtlSeconds: config.get('ACCESS_TOKEN_TTL_SECONDS', { infer: true }),
        refreshTokenTtlDays: config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }),
      }),
    },
  ],
  exports: [CPF_HASHER, ACCESS_TOKEN_ISSUER, JwtAuthGuard],
})
export class IdentityModule {}
