import { Inject, Injectable } from '@nestjs/common';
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
import { EmailAlreadyRegisteredError } from '../../domain/errors';
import { CLOCK, type Clock } from '../ports/clock';
import { CPF_HASHER, type CpfHasher } from '../ports/cpf-hasher';
import { INVITATION_OPTIONS, type InvitationOptions } from '../ports/invitation-options';
import {
  INVITATION_TOKEN_GENERATOR,
  type InvitationTokenGenerator,
} from '../ports/invitation-token-generator';
import { INVITATION_REPOSITORY, type InvitationRepository } from '../ports/invitation.repository';
import { PERSON_REPOSITORY, type PersonRepository } from '../ports/person.repository';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';

const MS_PER_HOUR = 3_600_000;
const DEFAULT_CONTEXT = 'onboarding';

export interface CreateInvitationCommand {
  tenantId: string;
  condominiumId: string;
  fullName: string;
  email: string;
  phone?: string;
  cpf?: string;
  channel?: InvitationChannel;
  context?: string;
}

export interface CreateInvitationResult {
  invitation: Invitation;
  // Devolvido uma única vez, para quem convida repassar o link (ADR-0010).
  token: string;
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
  ) {}

  async execute(command: CreateInvitationCommand): Promise<CreateInvitationResult> {
    const email = Email.create(command.email);
    const phone = command.phone ? Phone.create(command.phone) : undefined;
    const cpf = command.cpf ? Cpf.create(command.cpf) : undefined;
    const channel = command.channel ?? InvitationChannel.Email;

    if (channel === InvitationChannel.Phone && !phone) {
      throw new InvalidValueError('phone', 'obrigatório para convite por telefone');
    }

    const existingUser = await this.users.findByEmail(email.value);
    if (existingUser && existingUser.status !== UserStatus.Invited) {
      throw new EmailAlreadyRegisteredError();
    }
    if (existingUser && existingUser.tenantId !== command.tenantId) {
      throw new EmailAlreadyRegisteredError();
    }

    const now = this.clock.now();
    const cpfHash = cpf ? this.cpfHasher.hash(cpf) : undefined;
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
      expiresAt: new Date(now.getTime() + this.options.ttlHours * MS_PER_HOUR),
      now,
    });

    await this.transaction.run(async () => {
      await this.people.save(person, cpfHash);
      await this.users.save(user);
      await this.invitations.save(invitation);
    });

    await this.events.publishAll(invitation.pullDomainEvents());

    return { invitation, token: generated.token };
  }

  private async resolvePerson(
    command: CreateInvitationCommand,
    context: {
      cpf?: Cpf;
      cpfHash?: string;
      phone?: Phone;
      existingUser: User | null;
    },
  ): Promise<Person> {
    // Reconvite reaproveita a pessoa do acesso pendente, senão o CPF já cadastrado, para não
    // duplicar identidade física no tenant (RN-007).
    if (context.existingUser) {
      const person = await this.people.findByIdForTenant(
        context.existingUser.personId,
        command.tenantId,
      );
      if (person) return person;
    }

    if (context.cpfHash) {
      const person = await this.people.findByCpfHashForTenant(context.cpfHash, command.tenantId);
      if (person) return person;
    }

    return Person.create({
      tenantId: command.tenantId,
      fullName: command.fullName,
      phone: context.phone,
      cpf: context.cpf,
    });
  }
}
