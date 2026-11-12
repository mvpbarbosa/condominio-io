import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAIL_SENDER, type MailSender } from '../../../../shared/application/mail-sender';
import { Email } from '../../../../shared/domain/value-objects/email';
import { PasswordReset } from '../../domain/entities/password-reset';
import type { User } from '../../domain/entities/user';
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
// email de outra pessoa. Vale também para o envio feito pela administração.
export const MAX_RESET_REQUESTS_PER_HOUR = 3;

export enum PasswordResetDelivery {
  Sent = 'SENT',
  EmailDisabled = 'EMAIL_DISABLED',
  TooManyRequests = 'TOO_MANY_REQUESTS',
}

// Gera o link de nova senha e manda para o email do acesso, pedido pela própria pessoa ou pela
// administração. O email sai sem quem pediu esperar por ele (ADR-0028).
@Injectable()
export class PasswordResetIssuer {
  private readonly logger = new Logger(PasswordResetIssuer.name);

  constructor(
    @Inject(PERSON_REPOSITORY) private readonly people: PersonRepository,
    @Inject(PASSWORD_RESET_REPOSITORY) private readonly resets: PasswordResetRepository,
    @Inject(PASSWORD_RESET_TOKEN_GENERATOR) private readonly tokens: PasswordResetTokenGenerator,
    @Inject(PASSWORD_RESET_OPTIONS) private readonly options: PasswordResetOptions,
    @Inject(APP_LINKS) private readonly links: AppLinks,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  get emailEnabled(): boolean {
    return this.mail.enabled;
  }

  async issue(user: User): Promise<PasswordResetDelivery> {
    const now = this.clock.now();
    const since = new Date(now.getTime() - MS_PER_HOUR);
    if ((await this.resets.countCreatedSince(user.id, since)) >= MAX_RESET_REQUESTS_PER_HOUR) {
      return PasswordResetDelivery.TooManyRequests;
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
      to: user.email.value,
      fullName: person?.fullName ?? '',
      link: this.links.passwordReset(generated.token),
      ttlMinutes: this.options.ttlMinutes,
    });
    void this.mail.send(message).catch((error: unknown) => {
      this.logger.error({ err: error }, 'Password reset email failed');
    });
    return this.mail.enabled ? PasswordResetDelivery.Sent : PasswordResetDelivery.EmailDisabled;
  }
}

export interface RequestPasswordResetCommand {
  email: string;
}

// Rota pública: a resposta é a mesma exista a conta ou não, para nem ela nem o tempo revelarem se
// o email tem acesso (ADR-0028).
@Injectable()
export class RequestPasswordResetUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(TENANT_ACCESS) private readonly tenants: TenantAccess,
    private readonly issuer: PasswordResetIssuer,
  ) {}

  // Sem email configurado, ninguém recupera a senha por aqui: a tela avisa em vez de prometer um
  // email que não vai chegar.
  get available(): boolean {
    return this.issuer.emailEnabled;
  }

  async execute(command: RequestPasswordResetCommand): Promise<void> {
    const email = Email.create(command.email);
    const user = await this.users.findByEmail(email.value);
    // Convidado ainda não tem senha: o caminho dele é o link do convite.
    if (!user?.canAuthenticate || !(await this.tenants.isActive(user.tenantId))) return;
    await this.issuer.issue(user);
  }
}
