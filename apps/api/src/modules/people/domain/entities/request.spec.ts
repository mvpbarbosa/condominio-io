import { describe, expect, it } from 'vitest';
import { RequestAlreadyReviewedError } from '../errors';
import { Request, RequestStatus, RequestType } from './request';

const NOW = new Date('2026-09-29T12:00:00Z');

function open(): Request {
  return Request.open({
    condominiumId: 'cond-1',
    requestedByUserId: 'user-1',
    type: RequestType.ResidentUpdate,
    payload: { phone: '+5511912345678' },
    now: NOW,
  });
}

describe('Request', () => {
  it('abre pendente e registra o evento de criação', () => {
    const request = open();

    expect(request.status).toBe(RequestStatus.Pending);
    expect(request.isPending).toBe(true);
    expect(request.pullDomainEvents().map((event) => event.name)).toEqual([
      'people.request.created',
    ]);
  });

  it('aprova guardando quem revisou e quando', () => {
    const request = open();
    request.pullDomainEvents();

    request.approve('reviewer-1', NOW);

    expect(request.status).toBe(RequestStatus.Approved);
    expect(request.reviewedByUserId).toBe('reviewer-1');
    expect(request.reviewedAt).toEqual(NOW);
    expect(request.pullDomainEvents().map((event) => event.name)).toEqual([
      'people.request.reviewed',
    ]);
  });

  it('rejeita e não aceita segunda revisão', () => {
    const request = open();
    request.reject('reviewer-1', NOW);

    expect(request.status).toBe(RequestStatus.Rejected);
    expect(() => request.approve('reviewer-2', NOW)).toThrow(RequestAlreadyReviewedError);
  });

  it('entrega o payload como cópia', () => {
    const request = open();
    const payload = request.payload;
    payload.phone = 'alterado';

    expect(request.payload.phone).toBe('+5511912345678');
  });
});
