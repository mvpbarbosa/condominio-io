import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { InvitationTokenGenerator } from '../../application/ports/invitation-token-generator';
import type {
  GeneratedRefreshToken,
  RefreshTokenGenerator,
} from '../../application/ports/refresh-token-generator';

const TOKEN_BYTES = 32;

// Token opaco de alta entropia, usado por refresh token e por convite: SHA-256 basta para
// guardá-lo, porque não há o que adivinhar por força bruta como aconteceria com senha ou CPF.
@Injectable()
export class RandomOpaqueTokenGenerator implements RefreshTokenGenerator, InvitationTokenGenerator {
  generate(): GeneratedRefreshToken {
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
