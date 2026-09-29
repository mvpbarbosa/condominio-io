import { describe, expect, it } from 'vitest';
import { Invitation, InvitationChannel } from '../entities/invitation';
import { invitationIsValid } from './invitation-is-valid.specification';

const NOW = new Date('2026-09-29T12:00:00Z');

function issue(): Invitation {
  return Invitation.issue({
    tenantId: 'tenant-1',
    condominiumId: 'cond-1',
    personId: 'person-1',
    channel: InvitationChannel.Email,
    destination: 'maria@exemplo.com',
    tokenHash: 'hash',
    context: 'onboarding',
    expiresAt: new Date('2026-10-02T12:00:00Z'),
    now: NOW,
  });
}

describe('invitationIsValid', () => {
  it('aceita convite pendente dentro da validade', () => {
    expect(invitationIsValid(issue(), NOW)).toBe(true);
  });

  it('recusa convite vencido', () => {
    expect(invitationIsValid(issue(), new Date('2026-10-03T12:00:00Z'))).toBe(false);
  });

  it('recusa convite já aceito', () => {
    const invitation = issue();
    invitation.accept(NOW);

    expect(invitationIsValid(invitation, NOW)).toBe(false);
  });
});
