import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAIL_SENDER, type MailSender } from '../../../../shared/application/mail-sender';
import { Email } from '../../../../shared/domain/value-objects/email';
import { PasswordReset } from '../../domain/entities/password-reset';
import { passwordResetMail } from '../mail/identity-mails';
import { APP_LINKS, type AppLinks } from '../ports/app-links';
import { CLOCK, type Clock } from '../ports/clock';
import { PERSON_REPOSITORY, type PersonRepository } from '../ports/person.repository';
import { PASSWORD_RESET_OPTIONS, type PasswordResetOptions } from '../ports/password-reset-options';
import {
  PASSWORD_RESET_TOKEN_GENERATOR,
  type PasswordResetTokenGenerator,
} from '../ports/password-reset-token-generator';
import {
  PASSWORD_RESET_REPOSITORY,
  type PasswordResetRepository,
} from '../ports/password-reset.repository';
import { TENANT_ACCESS, type TenantAccess } from '../ports/tenant-access';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';

const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
// Limite por conta, além do limite por IP da rota: ninguém usa o formulário para encher a caixa de
// email de outra pessoa.
export const MAX_RESET_REQUESTS_PER_HOUR = 3;

export interface RequestPasswordResetCommand {
  email: string;
}

// Rota pública: a resposta é a mesma exista a conta ou não, e o email sai sem a resposta esperar
// por ele, para o tempo também não revelar se o email tem acesso (ADR-0028).
@Injectable()
export class RequestPasswordResetUseCase {
  private readonly logger = new Logger(RequestPasswordResetUseCase.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PERSON_REPOSITORY) private readonly people: PersonRepository,
    @Inject(PASSWORD_RESET_REPOSITORY) private readonly resets: PasswordResetRepository,
    @Inject(PASSWORD_RESET_TOKEN_GENERATOR) private readonly tokens: PasswordResetTokenGenerator,
    @Inject(PASSWORD_RESET_OPTIONS) private readonly options: PasswordResetOptions,
    @Inject(APP_LINKS) private readonly links: AppLinks,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    @Inject(TENANT_ACCESS) private readonly tenants: TenantAccess,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: RequestPasswordResetCommand): Promise<void> {
    const email = Email.create(command.email);
    const user = await this.users.findByEmail(email.value);
    // Convidado ainda não tem senha: o caminho dele é o link do convite.
    if (!user?.canAuthenticate || !(await this.tenants.isActive(user.tenantId))) return;

    const now = this.clock.now();
    const since = new Date(now.getTime() - MS_PER_HOUR);
    if ((await this.resets.countCreatedSince(user.id, since)) >= MAX_RESET_REQUESTS_PER_HOUR) {
      return;
    }

    const person = await this.people.findByIdForTenant(user.personId, user.tenantId);
    const generated = this.tokens.generate();
    await this.resets.saveReplacingOpen(
      PasswordReset.issue({
        userId: user.id,
        tokenHash: generated.tokenHash,
        expiresAt: new Date(now.getTime() + this.options.ttlMinutes * MS_PER_MINUTE),
        createdAt: now,
      }),
    );

    const message = passwordResetMail({
      to: email.value,
      fullName: person?.fullName ?? '',
      link: this.links.passwordReset(generated.token),
      ttlMinutes: this.options.ttlMinutes,
    });
    void this.mail.send(message).catch((error: unknown) => {
      this.logger.error({ err: error }, 'Password reset email failed');
    });
  }
}
