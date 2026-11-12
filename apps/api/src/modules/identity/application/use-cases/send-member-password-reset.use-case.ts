import { Inject, Injectable } from '@nestjs/common';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../../../shared/application/domain-event-publisher';
import { MemberNotFoundError, PasswordResetNotAllowedError } from '../../domain/errors';
import { MemberPasswordResetSent } from '../../domain/events/member-password-reset-sent.event';
import { CLOCK, type Clock } from '../ports/clock';
import { MEMBERSHIP_REPOSITORY, type MembershipRepository } from '../ports/membership.repository';
import { USER_REPOSITORY, type UserRepository } from '../ports/user.repository';
import { PasswordResetDelivery, PasswordResetIssuer } from './request-password-reset.use-case';

export interface SendMemberPasswordResetCommand {
  tenantId: string;
  condominiumId: string;
  membershipId: string;
}

// A administração não vê nem define a senha de ninguém (ADR-0025): manda o mesmo link que a pessoa
// pediria em "Esqueci minha senha", para o email do acesso dela, e o envio fica na auditoria.
@Injectable()
export class SendMemberPasswordResetUseCase {
  constructor(
    @Inject(MEMBERSHIP_REPOSITORY) private readonly memberships: MembershipRepository,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    private readonly issuer: PasswordResetIssuer,
    @Inject(DOMAIN_EVENT_PUBLISHER) private readonly events: DomainEventPublisher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(command: SendMemberPasswordResetCommand): Promise<PasswordResetDelivery> {
    // Membro de outro condomínio responde como inexistente.
    const membership = await this.memberships.findByIdForCondominium(
      command.membershipId,
      command.condominiumId,
    );
    if (!membership) {
      throw new MemberNotFoundError();
    }
    const user = await this.users.findByIdForTenant(membership.userId, command.tenantId);
    // Convidado ainda não tem senha (o caminho dele é o convite), e membro suspenso não usa este
    // condomínio.
    if (!membership.isActive || !user?.canAuthenticate) {
      throw new PasswordResetNotAllowedError();
    }

    const delivery = await this.issuer.issue(user);
    if (delivery === PasswordResetDelivery.Sent) {
      await this.events.publishAll([
        new MemberPasswordResetSent(
          membership.id,
          membership.condominiumId,
          user.id,
          this.clock.now(),
        ),
      ]);
    }
    return delivery;
  }
}
