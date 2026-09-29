import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../ports/clock';
import {
  REFRESH_TOKEN_GENERATOR,
  type RefreshTokenGenerator,
} from '../ports/refresh-token-generator';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from '../ports/refresh-token.repository';

export interface LogoutCommand {
  refreshToken: string;
}

// Idempotente e silencioso: token desconhecido não diferencia a resposta, para não servir de
// oráculo de tokens válidos.
@Injectable()
export class LogoutUseCase {
  constructor(
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(REFRESH_TOKEN_GENERATOR) private readonly refreshTokenGenerator: RefreshTokenGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: LogoutCommand): Promise<void> {
    const presented = await this.refreshTokens.findByHash(
      this.refreshTokenGenerator.hash(command.refreshToken),
    );
    if (!presented) return;

    await this.refreshTokens.revokeFamily(presented.familyId, this.clock.now());
  }
}
