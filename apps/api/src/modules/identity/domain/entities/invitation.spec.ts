import { describe, expect, it } from 'vitest';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { InvitationExpiredError, InvitationInvalidError } from '../errors';
import { Invitation, InvitationChannel, InvitationStatus } from './invitation';

const NOW = new Date('2026-09-29T12:00:00Z');
const LATER = new Date('2026-10-02T12:00:00Z');

function issue(overrides: Partial<Parameters<typeof Invitation.issue>[0]> = {}): Invitation {
  return Invitation.issue({
    tenantId: 'tenant-1',
    condominiumId: 'cond-1',
    personId: 'person-1',
    channel: InvitationChannel.Email,
    destination: 'maria@exemplo.com',
    tokenHash: 'hash:token',
    context: 'onboarding',
    expiresAt: LATER,
    now: NOW,
    ...overrides,
  });
}

describe('Invitation', () => {
  it('nasce pendente e registra o evento de envio', () => {
    const invitation = issue();

    expect(invitation.status).toBe(InvitationStatus.Pending);
    expect(invitation.isUsable(NOW)).toBe(true);
    expect(invitation.pullDomainEvents().map((event) => event.name)).toEqual([
      'identity.invitation.sent',
    ]);
  });

  it('rejeita validade no passado', () => {
    expect(() => issue({ expiresAt: new Date('2026-09-28T12:00:00Z') })).toThrow(InvalidValueError);
  });

  it('rejeita destino vazio', () => {
    expect(() => issue({ destination: '   ' })).toThrow(InvalidValueError);
  });

  it('aceita uma vez e registra o evento de aceite', () => {
    const invitation = issue();
    invitation.pullDomainEvents();

    invitation.accept(NOW);

    expect(invitation.status).toBe(InvitationStatus.Accepted);
    expect(invitation.usedAt).toEqual(NOW);
    expect(invitation.pullDomainEvents().map((event) => event.name)).toEqual([
      'identity.invitation.accepted',
    ]);
  });

  it('não aceita duas vezes', () => {
    const invitation = issue();
    invitation.accept(NOW);

    expect(() => invitation.accept(NOW)).toThrow(InvitationInvalidError);
  });

  it('não aceita depois da validade', () => {
    const invitation = issue();

    expect(() => invitation.accept(new Date('2026-10-03T12:00:00Z'))).toThrow(
      InvitationExpiredError,
    );
  });

  it('expira apenas convite pendente', () => {
    const accepted = issue();
    accepted.accept(NOW);
    accepted.expire();
    expect(accepted.status).toBe(InvitationStatus.Accepted);

    const pending = issue();
    pending.expire();
    expect(pending.status).toBe(InvitationStatus.Expired);
    expect(pending.isUsable(NOW)).toBe(false);
  });

  it('cancela convite pendente e recusa cancelar de novo', () => {
    const invitation = issue();

    invitation.cancel();

    expect(invitation.status).toBe(InvitationStatus.Cancelled);
    expect(() => invitation.cancel()).toThrow(InvitationInvalidError);
  });
});
