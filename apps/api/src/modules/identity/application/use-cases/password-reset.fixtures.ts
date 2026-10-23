import type { MailMessage, MailSender } from '../../../../shared/application/mail-sender';
import type { PasswordReset } from '../../domain/entities/password-reset';
import { PasswordResetInvalidError } from '../../domain/errors';
import type { AppLinks } from '../ports/app-links';
import type { PasswordResetOptions } from '../ports/password-reset-options';
import type {
  GeneratedPasswordResetToken,
  PasswordResetTokenGenerator,
} from '../ports/password-reset-token-generator';
import type { PasswordResetRepository } from '../ports/password-reset.repository';

export const PASSWORD_RESET_TEST_OPTIONS: PasswordResetOptions = { ttlMinutes: 60 };

export const TEST_APP_LINKS: AppLinks = {
  invitation: (token) => `https://app.test/convite/${token}`,
  passwordReset: (token) => `https://app.test/redefinir-senha/${token}`,
};

export class RecordingMailSender implements MailSender {
  readonly sent: MailMessage[] = [];

  constructor(
    readonly enabled = true,
    private readonly failing = false,
  ) {}

  send(message: MailMessage): Promise<void> {
    if (this.failing) return Promise.reject(new Error('smtp down'));
    this.sent.push(message);
    return Promise.resolve();
  }
}

export class InMemoryPasswordResetRepository implements PasswordResetRepository {
  readonly resets: PasswordReset[] = [];
  private readonly used = new Set<string>();

  findByTokenHash(tokenHash: string): Promise<PasswordReset | null> {
    return Promise.resolve(this.resets.find((reset) => reset.tokenHash === tokenHash) ?? null);
  }

  saveReplacingOpen(reset: PasswordReset): Promise<void> {
    for (const open of this.resets) {
      if (open.userId === reset.userId && open.isUsableAt(reset.createdAt)) {
        open.use(reset.createdAt);
        this.used.add(open.id);
      }
    }
    this.resets.push(reset);
    return Promise.resolve();
  }

  markUsed(reset: PasswordReset): Promise<void> {
    if (this.used.has(reset.id)) return Promise.reject(new PasswordResetInvalidError());
    this.used.add(reset.id);
    return Promise.resolve();
  }

  countCreatedSince(userId: string, since: Date): Promise<number> {
    return Promise.resolve(
      this.resets.filter(
        (reset) => reset.userId === userId && reset.createdAt.getTime() >= since.getTime(),
      ).length,
    );
  }
}

export class SequentialPasswordResetTokenGenerator implements PasswordResetTokenGenerator {
  private counter = 0;

  generate(): GeneratedPasswordResetToken {
    this.counter += 1;
    const token = `reset-token-${this.counter}`;
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return `hash:${token}`;
  }
}
