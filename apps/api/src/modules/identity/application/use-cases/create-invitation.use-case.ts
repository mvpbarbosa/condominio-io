import { Inject, Injectable, Logger } from '@nestjs/common';
import { MAIL_SENDER, type MailSender } from '../../../../shared/application/mail-sender';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import {
  TRANSACTION_RUNNER,
  type TransactionRunner,
} from '../../../../shared/application/transaction-runner';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { Cpf } from '../../../../shared/domain/value-objects/cpf';
import { Email } from '../../../../shared/domain/value-objects/email';
import { Phone } from '../../../../shared/domain/value-objects/phone';
import { Invitation, InvitationChannel } from '../../domain/entities/invitation';
import { Person } from '../../domain/entities/person';
import { User, UserStatus } from '../../domain/entities/user';
import {
  EmailAlreadyRegisteredError,
  InvitationCpfMismatchError,
  PersonAlreadyHasAccessError,
  RoleAssignmentForbiddenError,
  RoleNotFoundError,
} from '../../domain/errors';
import { invitationMail } from '../mail/identity-mails';
import { APP_LINKS, type AppLinks } from '../ports/app-links';
import { CLOCK, type Clock } from '../ports/clock';
import { CPF_HASHER, type CpfHasher } from '../ports/cpf-hasher';
import { INVITATION_OPTIONS, type InvitationOptions } from '../ports/invitation-options';
import {
  INVITATION_TOKEN_GENERATOR,
  type InvitationTokenGenerator,
} from '../ports/invitation-token-generator';
import { INVITATION_REPOSITORY, type InvitationRepository } from '../ports/invitation.repository';
import { PERSON_REPOSITORY, type PersonRepository } from '../ports/person.repository';
import { ROLE_REPOSITORY, type RoleRepository } from '../ports/role.repository';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';

const MS_PER_HOUR = 3_600_000;
const DEFAULT_CONTEXT = 'onboarding';

export interface CreateInvitationCommand {
  tenantId: string;
  condominiumId: string;
  fullName: string;
  email: string;
  phone?: string;
  // Todo acesso tem CPF; só o admin da plataforma, criado por comando, fica sem (ADR-0031).
  cpf: string;
  channel?: InvitationChannel;
  context?: string;
  // Papel que o aceite concede; sem ele, o convidado entra como morador.
  roleId?: string;
  // Quem convida tem role.manage: convidar já com papel é atribuir papel (ADR-0020).
  canAssignRoles?: boolean;
}

export interface CreateInvitationResult {
  invitation: Invitation;
  // Devolvido uma única vez, para quem convida repassar o link (ADR-0010).
  token: string;
  // O link também foi por email; sem SMTP ou com falha no envio, fica só o link na tela (ADR-0028).
  emailSent: boolean;
}

@Injectable()
export class CreateInvitationUseCase {
  constructor(
    @Inject(PERSON_REPOSITORY) private readonly people: PersonRepository,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(INVITATION_REPOSITORY) private readonly invitations: InvitationRepository,
    @Inject(CPF_HASHER) private readonly cpfHasher: CpfHasher,
    @Inject(INVITATION_TOKEN_GENERATOR) private readonly tokens: InvitationTokenGenerator,
    @Inject(INVITATION_OPTIONS) private readonly options: InvitationOptions,
    @Inject(TRANSACTION_RUNNER) private readonly transaction: TransactionRunner,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ROLE_REPOSITORY) private readonly roles: RoleRepository,
    @Inject(MAIL_SENDER) private readonly mail: MailSender,
    @Inject(APP_LINKS) private readonly links: AppLinks,
  ) {}

  private readonly logger = new Logger(CreateInvitationUseCase.name);

  async execute(command: CreateInvitationCommand): Promise<CreateInvitationResult> {
    const email = Email.create(command.email);
    const phone = command.phone ? Phone.create(command.phone) : undefined;
    const cpf = Cpf.create(command.cpf);
    const channel = command.channel ?? InvitationChannel.Email;

    if (channel === InvitationChannel.Phone && !phone) {
      throw new InvalidValueError('phone', 'obrigatório para convite por telefone');
    }
    await this.assertGrantableRole(command);

    const existingUser = await this.users.findByEmail(email.value);
    if (existingUser && existingUser.status !== UserStatus.Invited) {
      throw new EmailAlreadyRegisteredError();
    }
    if (existingUser && existingUser.tenantId !== command.tenantId) {
      throw new EmailAlreadyRegisteredError();
    }

    const now = this.clock.now();
    const cpfHash = this.cpfHasher.hash(cpf);
    const person = await this.resolvePerson(command, { cpf, cpfHash, phone, existingUser });
    const user =
      existingUser ?? User.invite({ tenantId: command.tenantId, personId: person.id, email });

    const generated = this.tokens.generate();
    const invitation = Invitation.issue({
      tenantId: command.tenantId,
      condominiumId: command.condominiumId,
      personId: person.id,
      channel,
      destination: channel === InvitationChannel.Email ? email.value : (phone?.value ?? ''),
      tokenHash: generated.tokenHash,
      context: command.context ?? DEFAULT_CONTEXT,
      roleId: command.roleId,
      expiresAt: new Date(now.getTime() + this.options.ttlHours * MS_PER_HOUR),
      now,
    });

    await this.transaction.run(async () => {
      await this.people.save(person, cpfHash);
      await this.users.save(user);
      await this.invitations.save(invitation);
    });

    await this.events.publishAll(invitation.pullDomainEvents());

    const emailSent =
      channel === InvitationChannel.Email &&
      (await this.sendEmail(email.value, person.fullName, generated.token));
    return { invitation, token: generated.token, emailSent };
  }

  // Falha no envio não desfaz o convite: ele já existe, e o link volta na resposta para repassar.
  private async sendEmail(to: string, fullName: string, token: string): Promise<boolean> {
    if (!this.mail.enabled) return false;
    try {
      await this.mail.send(
        invitationMail({
          to,
          fullName,
          link: this.links.invitation(token),
          ttlHours: this.options.ttlHours,
        }),
      );
      return true;
    } catch (error) {
      this.logger.error({ err: error }, 'Invitation email failed');
      return false;
    }
  }

  private async assertGrantableRole(command: CreateInvitationCommand): Promise<void> {
    if (command.roleId === undefined) return;
    if (!command.canAssignRoles) {
      throw new RoleAssignmentForbiddenError();
    }
    const role = await this.roles.findByIdForCondominium(command.roleId, command.condominiumId);
    if (!role) {
      throw new RoleNotFoundError('roleId');
    }
  }

  private async resolvePerson(
    command: CreateInvitationCommand,
    context: {
      cpf: Cpf;
      cpfHash: string;
      phone?: Phone;
      existingUser: User | null;
    },
  ): Promise<Person> {
    const owner = await this.people.findByCpfHashForTenant(context.cpfHash, command.tenantId);

    // Reconvite reaproveita a pessoa do acesso pendente, que precisa ser a dona do CPF: sem CPF
    // ainda, passa a ter este; com outro, o convite é recusado em vez de trocar o CPF de alguém.
    if (context.existingUser) {
      const person = await this.people.findByIdForTenant(
        context.existingUser.personId,
        command.tenantId,
      );
      if (person) {
        if (owner ? owner.id !== person.id : person.cpfLast4 !== undefined) {
          throw new InvitationCpfMismatchError();
        }
        if (!owner) person.changeCpf(context.cpf);
        return person;
      }
    }

    // O CPF já cadastrado reaproveita a pessoa, para não duplicar identidade física no tenant
    // (RN-007), e quem já tem acesso não ganha um segundo com outro email.
    if (owner) {
      if (await this.users.findByPersonId(owner.id)) {
        throw new PersonAlreadyHasAccessError();
      }
      return owner;
    }

    return Person.create({
      tenantId: command.tenantId,
      fullName: command.fullName,
      phone: context.phone,
      cpf: context.cpf,
    });
  }
}
