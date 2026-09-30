import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import { PlanChanged, type PlanSnapshot } from '../events/plan-changed.event';
import { Price } from '../value-objects/price';

const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 60;
const MAX_LIMIT_KEYS = 50;

export interface PlanProps {
  name: string;
  price: Price;
  // Limites comerciais ainda são decisão em aberto (docs/07): o plano guarda, nada lê ainda.
  limits: Record<string, unknown>;
  createdAt: Date;
}

function normalizeName(name: string): string {
  const normalized = name.trim().replace(/\s+/g, ' ');
  if (normalized.length < MIN_NAME_LENGTH || normalized.length > MAX_NAME_LENGTH) {
    throw new InvalidValueError('name', 'tamanho fora do permitido');
  }
  return normalized;
}

function assertLimits(limits: Record<string, unknown>): Record<string, unknown> {
  if (Object.keys(limits).length > MAX_LIMIT_KEYS) {
    throw new InvalidValueError('limits', 'chaves demais');
  }
  return { ...limits };
}

export class Plan extends AggregateRoot {
  private constructor(
    id: string,
    private props: PlanProps,
  ) {
    super(id);
  }

  static create(input: {
    id?: string;
    name: string;
    price: string;
    limits?: Record<string, unknown>;
    now: Date;
  }): Plan {
    const plan = new Plan(input.id ?? randomUUID(), {
      name: normalizeName(input.name),
      price: Price.create(input.price),
      limits: assertLimits(input.limits ?? {}),
      createdAt: input.now,
    });
    plan.record(
      new PlanChanged('platform.plan.created', plan.id, undefined, plan.snapshot(), input.now),
    );
    return plan;
  }

  static restore(id: string, props: PlanProps): Plan {
    return new Plan(id, props);
  }

  update(
    changes: { name?: string; price?: string; limits?: Record<string, unknown> },
    now: Date,
  ): void {
    const before = this.snapshot();
    const next: PlanProps = {
      ...this.props,
      name: changes.name === undefined ? this.props.name : normalizeName(changes.name),
      price: changes.price === undefined ? this.props.price : Price.create(changes.price),
      limits: changes.limits === undefined ? this.props.limits : assertLimits(changes.limits),
    };
    const unchanged =
      next.name === this.props.name &&
      next.price.equals(this.props.price) &&
      JSON.stringify(next.limits) === JSON.stringify(this.props.limits);
    if (unchanged) return;

    this.props = next;
    this.record(new PlanChanged('platform.plan.updated', this.id, before, this.snapshot(), now));
  }

  private snapshot(): PlanSnapshot {
    return { name: this.props.name, price: this.props.price.value, limits: this.props.limits };
  }

  get name(): string {
    return this.props.name;
  }

  get price(): Price {
    return this.props.price;
  }

  get limits(): Record<string, unknown> {
    return { ...this.props.limits };
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
