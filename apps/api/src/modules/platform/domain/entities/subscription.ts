import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { SubscriptionInvalidTransitionError } from '../errors';
import {
  SubscriptionChanged,
  type SubscriptionSnapshot,
} from '../events/subscription-changed.event';

export enum SubscriptionStatus {
  Trialing = 'TRIALING',
  Active = 'ACTIVE',
  PastDue = 'PAST_DUE',
  Cancelled = 'CANCELLED',
}

// A cobrança é externa no MVP: a plataforma registra o que o provedor informou. Cancelada é
// definitiva, e não se volta a teste.
const TRANSITIONS: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  [SubscriptionStatus.Trialing]: [
    SubscriptionStatus.Active,
    SubscriptionStatus.PastDue,
    SubscriptionStatus.Cancelled,
  ],
  [SubscriptionStatus.Active]: [SubscriptionStatus.PastDue, SubscriptionStatus.Cancelled],
  [SubscriptionStatus.PastDue]: [SubscriptionStatus.Active, SubscriptionStatus.Cancelled],
  [SubscriptionStatus.Cancelled]: [],
};

const STARTING_STATUSES = [SubscriptionStatus.Trialing, SubscriptionStatus.Active];

export interface SubscriptionProps {
  tenantId: string;
  planId: string;
  status: SubscriptionStatus;
  currentPeriodEnd: Date;
  createdAt: Date;
}

export class Subscription extends AggregateRoot {
  private constructor(
    id: string,
    private props: SubscriptionProps,
  ) {
    super(id);
  }

  static start(input: {
    id?: string;
    tenantId: string;
    planId: string;
    status: SubscriptionStatus;
    currentPeriodEnd: Date;
    now: Date;
  }): Subscription {
    if (!STARTING_STATUSES.includes(input.status)) {
      throw new InvalidValueError('status', 'assinatura começa em teste ou ativa');
    }
    if (input.currentPeriodEnd.getTime() <= input.now.getTime()) {
      throw new InvalidValueError('currentPeriodEnd', 'fim do período precisa estar no futuro');
    }
    const subscription = new Subscription(input.id ?? randomUUID(), {
      tenantId: input.tenantId,
      planId: input.planId,
      status: input.status,
      currentPeriodEnd: input.currentPeriodEnd,
      createdAt: input.now,
    });
    subscription.record(
      new SubscriptionChanged(
        'platform.subscription.started',
        subscription.id,
        input.tenantId,
        undefined,
        subscription.snapshot(),
        input.now,
      ),
    );
    return subscription;
  }

  static restore(id: string, props: SubscriptionProps): Subscription {
    return new Subscription(id, props);
  }

  update(
    changes: { status?: SubscriptionStatus; currentPeriodEnd?: Date; planId?: string },
    now: Date,
  ): void {
    const status = changes.status ?? this.props.status;
    const cancelled = this.props.status === SubscriptionStatus.Cancelled;
    const allowed = status === this.props.status || TRANSITIONS[this.props.status].includes(status);
    if (cancelled || !allowed) {
      throw new SubscriptionInvalidTransitionError(this.props.status, status);
    }

    const before = this.snapshot();
    this.props = {
      ...this.props,
      status,
      planId: changes.planId ?? this.props.planId,
      currentPeriodEnd: changes.currentPeriodEnd ?? this.props.currentPeriodEnd,
    };
    const after = this.snapshot();
    if (JSON.stringify(before) === JSON.stringify(after)) return;

    this.record(
      new SubscriptionChanged(
        'platform.subscription.updated',
        this.id,
        this.props.tenantId,
        before,
        after,
        now,
      ),
    );
  }

  private snapshot(): SubscriptionSnapshot {
    return {
      planId: this.props.planId,
      status: this.props.status,
      currentPeriodEnd: this.props.currentPeriodEnd.toISOString(),
    };
  }

  get isOpen(): boolean {
    return this.props.status !== SubscriptionStatus.Cancelled;
  }

  get tenantId(): string {
    return this.props.tenantId;
  }

  get planId(): string {
    return this.props.planId;
  }

  get status(): SubscriptionStatus {
    return this.props.status;
  }

  get currentPeriodEnd(): Date {
    return this.props.currentPeriodEnd;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
