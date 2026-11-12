import { randomUUID } from 'node:crypto';
import { AggregateRoot } from '../../../../shared/domain/aggregate-root';
import { InvalidValueError } from '../../../../shared/domain/domain-error';
import {
  addDays,
  assertDateOnly,
  localDateIn,
  weekdayOf,
  zonedDateTimeToInstant,
} from '../../../../shared/domain/local-time';
import { DateRange } from '../../../../shared/domain/value-objects/date-range';
import { TimeRange } from '../../../../shared/domain/value-objects/time-range';
import { SpaceInactiveError } from '../errors';
import {
  applyRulesChanges,
  assertSpaceRules,
  ReservationMode,
  type SpaceRules,
  type SpaceRulesChanges,
  type SpaceRulesInput,
} from '../value-objects/space-rules';

export enum SpaceStatus {
  Active = 'ACTIVE',
  Inactive = 'INACTIVE',
}

export interface WeeklyScheduleEntry {
  id: string;
  weekday: number;
  range: TimeRange;
}

export interface ScheduleException {
  id: string;
  date: string;
  isClosed: boolean;
  range?: TimeRange;
}

export interface SpaceBlockEntry {
  id: string;
  range: DateRange;
  reason: string;
  createdBy: string;
  createdAt: Date;
}

export interface SpaceProps {
  condominiumId: string;
  name: string;
  type: string;
  rules: SpaceRules;
  status: SpaceStatus;
  schedule: WeeklyScheduleEntry[];
  exceptions: ScheduleException[];
  blocks: SpaceBlockEntry[];
  createdAt: Date;
}

export interface CreateSpaceInput {
  id?: string;
  condominiumId: string;
  name: string;
  type: string;
  rules: SpaceRulesInput;
  now?: Date;
}

export interface ScheduleInput {
  weekday: number;
  startTime: string;
  endTime: string;
}

export interface ExceptionInput {
  date: string;
  isClosed: boolean;
  startTime?: string;
  endTime?: string;
}

const MINUTES_PER_DAY = 1440;
const MINUTES_PER_WEEK = 7 * MINUTES_PER_DAY;
const MIN_REASON_LENGTH = 3;
const MAX_REASON_LENGTH = 200;

// Faixa da grade em minutos da semana, a partir de domingo 00:00. A faixa de sábado que passa da
// meia-noite volta para o começo da semana, para encostar no domingo.
function weekIntervals(entry: WeeklyScheduleEntry): [number, number][] {
  const start = entry.weekday * MINUTES_PER_DAY + entry.range.startMinutes;
  const end = entry.weekday * MINUTES_PER_DAY + entry.range.endMinutes;
  return end > MINUTES_PER_WEEK
    ? [
        [start, MINUTES_PER_WEEK],
        [0, end - MINUTES_PER_WEEK],
      ]
    : [[start, end]];
}

function clashes(left: WeeklyScheduleEntry, right: WeeklyScheduleEntry): boolean {
  return weekIntervals(left).some(([leftStart, leftEnd]) =>
    weekIntervals(right).some(
      ([rightStart, rightEnd]) => leftStart < rightEnd && rightStart < leftEnd,
    ),
  );
}

function text(field: string, value: string, min: number, max: number): string {
  const normalized = value.trim().replace(/\s+/g, ' ');
  if (normalized.length < min || normalized.length > max) {
    throw new InvalidValueError(field, 'tamanho fora do permitido');
  }
  return normalized;
}

// Recurso reservável do condomínio. Horário, exceção e bloqueio só mudam pelo root, para que a
// disponibilidade nunca fique inconsistente (docs/01, tabela de aggregates).
export class Space extends AggregateRoot {
  private constructor(
    id: string,
    private props: SpaceProps,
  ) {
    super(id);
  }

  static create(input: CreateSpaceInput): Space {
    return new Space(input.id ?? randomUUID(), {
      condominiumId: input.condominiumId,
      name: text('name', input.name, 2, 80),
      // Tipo é texto livre (RN-032): o domínio não conhece a lista de categorias.
      type: text('type', input.type, 2, 40).toLowerCase(),
      rules: assertSpaceRules(input.rules),
      status: SpaceStatus.Active,
      schedule: [],
      exceptions: [],
      blocks: [],
      createdAt: input.now ?? new Date(),
    });
  }

  static restore(id: string, props: SpaceProps): Space {
    return new Space(id, props);
  }

  update(changes: { name?: string; type?: string; rules?: SpaceRulesChanges }): void {
    this.props = {
      ...this.props,
      name: changes.name === undefined ? this.props.name : text('name', changes.name, 2, 80),
      type:
        changes.type === undefined
          ? this.props.type
          : text('type', changes.type, 2, 40).toLowerCase(),
      rules: changes.rules ? applyRulesChanges(this.props.rules, changes.rules) : this.props.rules,
    };
  }

  deactivate(): void {
    this.props = { ...this.props, status: SpaceStatus.Inactive };
  }

  activate(): void {
    this.props = { ...this.props, status: SpaceStatus.Active };
  }

  // A grade semanal é substituída inteira: editar faixa por faixa abriria estados intermediários
  // com sobreposição (RN-034). A faixa que passa da meia-noite também não pode encostar na do dia
  // seguinte (ADR-0033).
  replaceSchedule(entries: ScheduleInput[]): void {
    const schedule = entries.map((entry): WeeklyScheduleEntry => {
      if (!Number.isInteger(entry.weekday) || entry.weekday < 0 || entry.weekday > 6) {
        throw new InvalidValueError('weekday', 'dia da semana vai de 0 (domingo) a 6 (sábado)');
      }
      return {
        id: randomUUID(),
        weekday: entry.weekday,
        range: TimeRange.create(entry.startTime, entry.endTime),
      };
    });

    for (const entry of schedule) {
      if (schedule.some((other) => other !== entry && clashes(other, entry))) {
        throw new InvalidValueError(
          'schedule',
          'faixas não podem se sobrepor, nem a que passa da meia-noite com a do dia seguinte',
        );
      }
    }

    this.props = { ...this.props, schedule };
  }

  // Exceção sobrescreve o dia inteiro (RN-035): ou fecha, ou define o horário daquele dia.
  setException(input: ExceptionInput): ScheduleException {
    const date = assertDateOnly('date', input.date);
    const range = input.isClosed
      ? undefined
      : TimeRange.create(input.startTime ?? '', input.endTime ?? '');

    const existing = this.props.exceptions.find((exception) => exception.date === date);
    const exception: ScheduleException = {
      id: existing?.id ?? randomUUID(),
      date,
      isClosed: input.isClosed,
      range,
    };
    this.props = {
      ...this.props,
      exceptions: [...this.props.exceptions.filter((item) => item.date !== date), exception],
    };
    return exception;
  }

  block(input: {
    startAt: Date;
    endAt: Date;
    reason: string;
    createdBy: string;
    now: Date;
  }): SpaceBlockEntry {
    const range = DateRange.create(input.startAt, input.endAt);
    if (range.endAt <= input.now) {
      throw new InvalidValueError('endAt', 'bloqueio precisa terminar no futuro');
    }
    const block: SpaceBlockEntry = {
      id: randomUUID(),
      range,
      reason: text('reason', input.reason, MIN_REASON_LENGTH, MAX_REASON_LENGTH),
      createdBy: input.createdBy,
      createdAt: input.now,
    };
    this.props = { ...this.props, blocks: [...this.props.blocks, block] };
    return block;
  }

  // Horário do dia pela grade ou pela exceção, ainda sem bloqueios, já convertido em instantes.
  private scheduledWindowsOn(date: string, timeZone: string): DateRange[] {
    if (!this.isActive) return [];

    const exception = this.props.exceptions.find((item) => item.date === date);
    const ranges = exception
      ? exception.range
        ? [exception.range]
        : []
      : this.props.schedule
          .filter((entry) => entry.weekday === weekdayOf(date))
          .map((entry) => entry.range);

    return ranges
      .map((range) =>
        DateRange.create(
          zonedDateTimeToInstant(date, range.startMinutes, timeZone),
          zonedDateTimeToInstant(date, range.endMinutes, timeZone),
        ),
      )
      .sort((left, right) => left.startAt.getTime() - right.startAt.getTime());
  }

  private get blockedRanges(): DateRange[] {
    return this.props.blocks.map((block) => block.range);
  }

  // Janelas em que o espaço funciona naquele dia local, já sem os bloqueios (RN-036).
  openWindowsOn(date: string, timeZone: string): DateRange[] {
    return this.scheduledWindowsOn(date, timeZone).flatMap((window) =>
      window.subtract(this.blockedRanges),
    );
  }

  // Horários reserváveis do dia, das faixas que começam nele: grade que parte da abertura em
  // passos da duração da reserva, sem os que cruzam bloqueio. A grade parte do horário programado,
  // e não da janela depois do bloqueio, para um bloqueio não deslocar os horários do resto do dia
  // (ADR-0014). No modo de período inteiro, cada faixa é um horário só (ADR-0033).
  slotsOn(date: string, timeZone: string): DateRange[] {
    const { reservationMode, reservationDuration } = this.props.rules;
    const blocked = this.blockedRanges;
    const windows = this.scheduledWindowsOn(date, timeZone);
    const slots =
      reservationMode === ReservationMode.FullPeriod
        ? windows
        : windows.flatMap((window) => {
            const step = (reservationDuration ?? MINUTES_PER_DAY) * 60_000;
            const steps: DateRange[] = [];
            for (
              let start = window.startAt.getTime();
              start + step <= window.endAt.getTime();
              start += step
            ) {
              steps.push(DateRange.create(new Date(start), new Date(start + step)));
            }
            return steps;
          });
    return slots.filter((slot) => !blocked.some((range) => range.overlaps(slot)));
  }

  // A faixa que passa da meia-noite pertence ao dia em que começa: um período que começa depois da
  // meia-noite pode ser dela, do dia anterior.
  private datesThatMayHold(period: DateRange, timeZone: string): string[] {
    const date = localDateIn(timeZone, period.startAt);
    return [date, addDays(date, -1)];
  }

  // SpaceIsOpenAtSpecification (docs/01 seção 5): o período cabe inteiro numa janela aberta.
  isOpenFor(period: DateRange, timeZone: string): boolean {
    return this.datesThatMayHold(period, timeZone).some((date) =>
      this.openWindowsOn(date, timeZone).some((window) => window.contains(period)),
    );
  }

  // O que a reserva exige: o período é exatamente um dos horários da grade.
  offersSlot(period: DateRange, timeZone: string): boolean {
    return this.datesThatMayHold(period, timeZone).some((date) =>
      this.slotsOn(date, timeZone).some(
        (slot) =>
          slot.startAt.getTime() === period.startAt.getTime() &&
          slot.endAt.getTime() === period.endAt.getTime(),
      ),
    );
  }

  assertActive(): void {
    if (!this.isActive) {
      throw new SpaceInactiveError();
    }
  }

  get isActive(): boolean {
    return this.props.status === SpaceStatus.Active;
  }

  get condominiumId(): string {
    return this.props.condominiumId;
  }

  get name(): string {
    return this.props.name;
  }

  get type(): string {
    return this.props.type;
  }

  get rules(): SpaceRules {
    return { ...this.props.rules, cancellationPolicy: { ...this.props.rules.cancellationPolicy } };
  }

  get status(): SpaceStatus {
    return this.props.status;
  }

  get schedule(): readonly WeeklyScheduleEntry[] {
    return this.props.schedule;
  }

  get exceptions(): readonly ScheduleException[] {
    return this.props.exceptions;
  }

  get blocks(): readonly SpaceBlockEntry[] {
    return this.props.blocks;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }
}
