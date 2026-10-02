import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { RequestAlreadyReviewedError } from '../errors';
import { RequestCreated } from '../events/request-created.event';
import { RequestReviewed } from '../events/request-reviewed.event';

export enum RequestStatus {
  Pending = 'PENDING',
  Approved = 'APPROVED',
  Rejected = 'REJECTED',
}

// Só o tipo que o MVP sabe aplicar. Veículo e demais entram junto com os módulos deles.
export enum RequestType {
  ResidentUpdate = 'RESIDENT_UPDATE',
}

export interface ResidentUpdatePayload {
  fullName?: string;
  phone?: string;
}

export interface RequestProps {
  condominiumId: string;
  requestedByUserId: string;
  type: RequestType;
  payload: ResidentUpdatePayload;
  status: RequestStatus;
  reviewedByUserId?: string;
  reviewedAt?: Date;
  createdAt: Date;
}

export interface OpenRequestInput {
  id?: string;
  condominiumId: string;
  requestedByUserId: string;
  type: RequestType;
  payload: ResidentUpdatePayload;
  now?: Date;
}

// Pedido de alteração feito pelo próprio morador e revisado por quem tem request.review.
export class Request extends AggregateRoot {
  private constructor(
    id: string,
    private props: RequestProps,
  ) {
    super(id);
  }

  static open(input: OpenRequestInput): Request {
    const now = input.now ?? new Date();
    const request = new Request(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      requestedByUserId: input.requestedByUserId,
      type: input.type,
      payload: input.payload,
      status: RequestStatus.Pending,
      createdAt: now,
    });
    request.record(
      new RequestCreated(request.id, input.condominiumId, input.requestedByUserId, now),
    );
    return request;
  }

  static restore(id: string, props: RequestProps): Request {
    return new Request(id, props);
  }

  approve(reviewerId: string, now: Date): void {
    this.review(RequestStatus.Approved, reviewerId, now);
  }

  reject(reviewerId: string, now: Date): void {
    this.review(RequestStatus.Rejected, reviewerId, now);
  }

  private review(status: RequestStatus, reviewerId: string, now: Date): void {
    if (this.props.status !== RequestStatus.Pending) {
      throw new RequestAlreadyReviewedError();
    }
    this.props = { ...this.props, status, reviewedByUserId: reviewerId, reviewedAt: now };
    this.record(new RequestReviewed(this.id, this.props.condominiumId, reviewerId, status, now));
  }

  get isPending(): boolean {
    return this.props.status === RequestStatus.Pending;
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get requestedByUserId(): string {
    return this.props.requestedByUserId;
  }

  get type(): RequestType {
    return this.props.type;
  }

  get payload(): ResidentUpdatePayload {
    return { ...this.props.payload };
  }

  get status(): RequestStatus {
    return this.props.status;
  }

  get reviewedByUserId(): string | undefined {
    return this.props.reviewedByUserId;
  }

  get reviewedAt(): Date | undefined {
    return this.props.reviewedAt;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
