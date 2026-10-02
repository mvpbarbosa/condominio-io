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
import { CurrentPasswordInvalidError } from '../../domain/errors';
import { CLOCK, type Clock } from '../ports/clock';
import { PASSWORD_HASHER, type PasswordHasher } from '../ports/password-hasher';
import {
  REFRESH_TOKEN_REPOSITORY,
  type RefreshTokenRepository,
} from '../ports/refresh-token.repository';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';

export interface ChangePasswordCommand {
  userId: string;
  currentPassword: string;
  newPassword: string;
}

@Injectable()
export class ChangePasswordUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(REFRESH_TOKEN_REPOSITORY) private readonly refreshTokens: RefreshTokenRepository,
    @Inject(PASSWORD_HASHER) private readonly passwords: PasswordHasher,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: ChangePasswordCommand): Promise<void> {
    const user = await this.users.findByIdForSession(command.userId);
    const storedHash = user?.canAuthenticate ? user.passwordHash : undefined;
    if (
      !user ||
      !storedHash ||
      !(await this.passwords.verify(storedHash, command.currentPassword))
    ) {
      throw new CurrentPasswordInvalidError();
    }

    const password = Password.create(command.newPassword);
    const now = this.clock.now();
    user.changePassword(await this.passwords.hash(password.value), now);

    // Quem conhecia a senha antiga não continua dentro: todas as sessões do usuário caem, e quem
    // trocou entra de novo com a senha nova (ADR-0025).
    await this.transaction.run(async () => {
      await this.users.save(user);
      await this.refreshTokens.revokeAllForUser(user.id, now);
    });
    await this.events.publishAll(user.pullDomainEvents());
  }
}
