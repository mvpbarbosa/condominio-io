import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { Cpf } from '../../../../shared/domain/value-objects/cpf';
import { InvitationChannel, InvitationStatus } from '../../domain/entities/invitation';
import type { User } from '../../domain/entities/user';
import { Person } from '../../domain/entities/person';
import { UserStatus } from '../../domain/entities/user';
import {
  EmailAlreadyRegisteredError,
  InvitationCpfMismatchError,
  PersonAlreadyHasAccessError,
  RoleAssignmentForbiddenError,
  RoleNotFoundError,
} from '../../domain/errors';
import { Role } from '../../domain/entities/role';
import { PERMISSIONS } from '../../domain/permissions';
import { CreateInvitationUseCase } from './create-invitation.use-case';
import {
  activeUser,
  FixedClock,
  InMemoryPersonRepository,
  InMemoryUserRepository,
  invitedUser,
} from './identity.fixtures';
import {
  FakeCpfHasher,
  ImmediateTransactionRunner,
  INVITATION_TEST_OPTIONS,
  InMemoryInvitationRepository,
  RecordingEventPublisher,
  SequentialInvitationTokenGenerator,
} from './invitation.fixtures';
import { RecordingMailSender, TEST_APP_LINKS } from './password-reset.fixtures';
import { InMemoryRoleRepository } from './role.fixtures';

const NOW = new Date('2026-09-29T12:00:00Z');
const CPF = '390.533.447-05';
const ADMINISTRADOR = Role.create({
  id: 'role-administrador',
  condominiumId: 'cond-1',
  name: 'administrador',
  permissionKeys: [PERMISSIONS.identityInvite],
});

function setup(options: { users?: User[]; people?: Person[]; mail?: RecordingMailSender } = {}) {
  const people = new InMemoryPersonRepository(options.people ?? []);
  const users = new InMemoryUserRepository(options.users ?? []);
  const invitations = new InMemoryInvitationRepository();
  const events = new RecordingEventPublisher();
  const transaction = new ImmediateTransactionRunner();
  const mail = options.mail ?? new RecordingMailSender();
  const useCase = new CreateInvitationUseCase(
    people,
    users,
    invitations,
    new FakeCpfHasher(),
    new SequentialInvitationTokenGenerator(),
    INVITATION_TEST_OPTIONS,
    transaction,
    events,
    new FixedClock(NOW),
    new InMemoryRoleRepository([ADMINISTRADOR]),
    mail,
    TEST_APP_LINKS,
  );
  return { useCase, people, users, invitations, events, transaction, mail };
}

const command = {
  tenantId: 'tenant-1',
  condominiumId: 'cond-1',
  fullName: 'Maria da Silva',
  email: 'maria@exemplo.com',
  cpf: CPF,
};

describe('CreateInvitationUseCase', () => {
  let context: ReturnType<typeof setup>;

  beforeEach(() => {
    context = setup();
  });

  it('cria pessoa, acesso pendente e convite, e devolve o token uma vez', async () => {
    const result = await context.useCase.execute(command);

    expect(result.token).toBe('invite-token-1');
    expect(result.invitation.status).toBe(InvitationStatus.Pending);
    expect(result.invitation.tokenHash).toBe('hash:invite-token-1');
    expect(result.invitation.destination).toBe('maria@exemplo.com');
    expect(result.invitation.expiresAt).toEqual(new Date('2026-10-02T12:00:00Z'));
    expect(context.users.saved[0].status).toBe(UserStatus.Invited);
    expect(context.people.saved).toHaveLength(1);
  });

  it('grava tudo na mesma transação e publica o evento depois', async () => {
    await context.useCase.execute(command);

    expect(context.transaction.calls).toBe(1);
    expect(context.events.published.map((event) => event.name)).toEqual([
      'identity.invitation.sent',
    ]);
  });

  it('recusa email de usuário já ativo', async () => {
    const withActive = setup({ users: [activeUser({ email: 'maria@exemplo.com' })] });

    await expect(withActive.useCase.execute(command)).rejects.toBeInstanceOf(
      EmailAlreadyRegisteredError,
    );
  });

  it('recusa email de outro tenant', async () => {
    const other = setup({ users: [invitedUser()] });

    await expect(
      other.useCase.execute({ ...command, tenantId: 'tenant-2', email: 'convidado@condominio.io' }),
    ).rejects.toBeInstanceOf(EmailAlreadyRegisteredError);
  });

  it('reconvida sem duplicar pessoa nem acesso', async () => {
    const pending = invitedUser();
    const person = Person.restore('person-2', { tenantId: 'tenant-1', fullName: 'Convidado' });
    const reinvite = setup({ users: [pending], people: [person] });

    const result = await reinvite.useCase.execute({
      ...command,
      email: 'convidado@condominio.io',
    });

    expect(result.invitation.personId).toBe('person-2');
    expect(reinvite.users.saved).toEqual([pending]);
    expect(reinvite.people.saved).toEqual([person]);
    expect(person.cpfLast4).toBe('4705');
  });

  it('exige CPF válido em todo convite', async () => {
    await expect(
      context.useCase.execute({ ...command, cpf: '123.456.789-00' }),
    ).rejects.toBeInstanceOf(InvalidValueError);
    expect(context.invitations.saved).toHaveLength(0);
  });

  it('reconvite com outro CPF é recusado, sem trocar o CPF de ninguém', async () => {
    const pending = invitedUser();
    const person = Person.restore('person-2', {
      tenantId: 'tenant-1',
      fullName: 'Convidado',
      cpfLast4: '1111',
    });
    const reinvite = setup({ users: [pending], people: [person] });

    await expect(
      reinvite.useCase.execute({ ...command, email: 'convidado@condominio.io' }),
    ).rejects.toBeInstanceOf(InvitationCpfMismatchError);
    expect(person.cpfLast4).toBe('1111');
  });

  it('CPF de quem já tem acesso com outro email é recusado', async () => {
    const person = Person.restore('person-9', { tenantId: 'tenant-1', fullName: 'Maria da Silva' });
    const withAccess = setup({
      users: [activeUser({ personId: 'person-9', email: 'maria.antiga@exemplo.com' })],
    });
    withAccess.people.registerCpfHash(`cpf:${Cpf.create(CPF).digits}`, person);

    await expect(withAccess.useCase.execute(command)).rejects.toBeInstanceOf(
      PersonAlreadyHasAccessError,
    );
  });

  it('reaproveita pessoa já cadastrada com o mesmo CPF no tenant', async () => {
    const person = Person.restore('person-9', { tenantId: 'tenant-1', fullName: 'Maria da Silva' });
    context.people.registerCpfHash(`cpf:${Cpf.create(CPF).digits}`, person);

    const result = await context.useCase.execute(command);

    expect(result.invitation.personId).toBe('person-9');
  });

  it('exige telefone quando o canal é telefone', async () => {
    await expect(
      context.useCase.execute({ ...command, channel: InvitationChannel.Phone }),
    ).rejects.toBeInstanceOf(InvalidValueError);
  });

  it('usa o telefone como destino no canal telefone', async () => {
    const result = await context.useCase.execute({
      ...command,
      channel: InvitationChannel.Phone,
      phone: '(11) 98765-4321',
    });

    expect(result.invitation.destination).toBe('+5511987654321');
  });

  describe('convite com papel (ADR-0020)', () => {
    it('grava o papel que o aceite vai conceder', async () => {
      const result = await context.useCase.execute({
        ...command,
        roleId: 'role-administrador',
        canAssignRoles: true,
      });

      expect(result.invitation.roleId).toBe('role-administrador');
    });

    it('exige role.manage de quem convida com papel', async () => {
      await expect(
        context.useCase.execute({ ...command, roleId: 'role-administrador' }),
      ).rejects.toBeInstanceOf(RoleAssignmentForbiddenError);
      expect(context.invitations.saved).toHaveLength(0);
    });

    it('recusa papel de outro condomínio', async () => {
      await expect(
        context.useCase.execute({
          ...command,
          condominiumId: 'cond-2',
          roleId: 'role-administrador',
          canAssignRoles: true,
        }),
      ).rejects.toBeInstanceOf(RoleNotFoundError);
    });

    it('sem papel, o convite continua valendo como morador', async () => {
      const result = await context.useCase.execute(command);

      expect(result.invitation.roleId).toBeUndefined();
    });
  });

  describe('email do convite', () => {
    it('manda o link do convite para o email convidado, com o nome da pessoa', async () => {
      const result = await context.useCase.execute(command);

      expect(result.emailSent).toBe(true);
      expect(context.mail.sent).toHaveLength(1);
      const [message] = context.mail.sent;
      expect(message?.to).toBe('maria@exemplo.com');
      expect(message?.text).toContain('Olá, Maria.');
      expect(message?.text).toContain(`https://app.test/convite/${result.token}`);
      expect(message?.text).toContain('72 horas');
    });

    it('sem SMTP o convite sai só com o link na tela', async () => {
      const disabled = setup({ mail: new RecordingMailSender(false) });

      const result = await disabled.useCase.execute(command);

      expect(result.emailSent).toBe(false);
      expect(disabled.mail.sent).toHaveLength(0);
      expect(disabled.invitations.saved).toHaveLength(1);
    });

    it('falha no envio não desfaz o convite', async () => {
      const failing = setup({ mail: new RecordingMailSender(true, true) });

      const result = await failing.useCase.execute(command);

      expect(result.emailSent).toBe(false);
      expect(failing.invitations.saved).toHaveLength(1);
    });

    it('nome com HTML entra escapado no corpo HTML', async () => {
      await context.useCase.execute({ ...command, fullName: 'Maria <b>Souza</b>' });

      expect(context.mail.sent[0]?.html).toContain('Olá, Maria.');
      const second = setup();
      await second.useCase.execute({ ...command, fullName: '<script>x</script> Souza' });
      expect(second.mail.sent[0]?.html).not.toContain('<script>');
      expect(second.mail.sent[0]?.html).toContain('&lt;script&gt;');
    });
  });
});
