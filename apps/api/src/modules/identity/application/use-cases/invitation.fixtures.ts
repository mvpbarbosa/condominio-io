import type { DomainEventPublisher } from '../../../../shared/application/domain-event-publisher';
import type { TransactionRunner } from '../../../../shared/application/transaction-runner';
import type { DomainEvent } from '../../../../shared/domain/domain-event';
import type { Cpf } from '../../../../shared/domain/value-objects/cpf';
import { Invitation, InvitationStatus } from '../../domain/entities/invitation';
import type { CpfHasher } from '../ports/cpf-hasher';
import type { InvitationOptions } from '../ports/invitation-options';
import type { InvitationRepository } from '../ports/invitation.repository';
import type {
  GeneratedInvitationToken,
  InvitationTokenGenerator,
} from '../ports/invitation-token-generator';

export const INVITATION_TEST_OPTIONS: InvitationOptions = { ttlHours: 72 };

export class InMemoryInvitationRepository implements InvitationRepository {
  readonly saved: Invitation[] = [];
  private readonly byId = new Map<string, Invitation>();

  constructor(invitations: Invitation[] = []) {
    for (const invitation of invitations) this.byId.set(invitation.id, invitation);
  }

  findByTokenHash(tokenHash: string): Promise<Invitation | null> {
    const found = [...this.byId.values()].find((invitation) => invitation.tokenHash === tokenHash);
    return Promise.resolve(found ?? null);
  }

  findPendingByCondominium(condominiumId: string): Promise<Invitation[]> {
    return Promise.resolve(
      [...this.byId.values()].filter(
        (invitation) =>
          invitation.condominiumId === condominiumId &&
          invitation.status === InvitationStatus.Pending,
      ),
    );
  }

  save(invitation: Invitation): Promise<void> {
    this.byId.set(invitation.id, invitation);
    this.saved.push(invitation);
    return Promise.resolve();
  }
}

export class SequentialInvitationTokenGenerator implements InvitationTokenGenerator {
  private counter = 0;

  generate(): GeneratedInvitationToken {
    this.counter += 1;
    const token = `invite-token-${this.counter}`;
    return { token, tokenHash: this.hash(token) };
  }

  hash(token: string): string {
    return `hash:${token}`;
  }
}

export class FakeCpfHasher implements CpfHasher {
  hash(cpf: Cpf): string {
    return `cpf:${cpf.digits}`;
  }
}

// Roda a operação direto: a atomicidade de verdade é coberta nos testes de integração.
export class ImmediateTransactionRunner implements TransactionRunner {
  calls = 0;

  run<T>(operation: () => Promise<T>): Promise<T> {
    this.calls += 1;
    return operation();
  }
}

export class RecordingEventPublisher implements DomainEventPublisher {
  readonly published: DomainEvent[] = [];

  publishAll(events: DomainEvent[]): Promise<void> {
    this.published.push(...events);
    return Promise.resolve();
  }
}
