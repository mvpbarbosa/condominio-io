import { InvalidValueError } from '../domain-error';

// Intervalo semiaberto [startAt, endAt): termina onde o próximo pode começar, igual ao
// tstzrange(..., '[)') da constraint de reservas (ADR-0004).
export class DateRange {
  private constructor(
    readonly startAt: Date,
    readonly endAt: Date,
  ) {}

  static create(startAt: Date, endAt: Date): DateRange {
    if (Number.isNaN(startAt.getTime()) || Number.isNaN(endAt.getTime())) {
      throw new InvalidValueError('period', 'data inválida');
    }
    if (endAt.getTime() <= startAt.getTime()) {
      throw new InvalidValueError('period', 'fim precisa ser depois do início');
    }
    return new DateRange(startAt, endAt);
  }

  overlaps(other: DateRange): boolean {
    return this.startAt < other.endAt && other.startAt < this.endAt;
  }

  contains(other: DateRange): boolean {
    return this.startAt <= other.startAt && other.endAt <= this.endAt;
  }

  get durationMinutes(): number {
    return (this.endAt.getTime() - this.startAt.getTime()) / 60_000;
  }

  // Remove os trechos ocupados e devolve o que sobra, em ordem.
  subtract(occupied: DateRange[]): DateRange[] {
    const sorted = [...occupied]
      .filter((range) => range.overlaps(this))
      .sort((left, right) => left.startAt.getTime() - right.startAt.getTime());

    const free: DateRange[] = [];
    let cursor = this.startAt;
    for (const range of sorted) {
      if (range.startAt > cursor) {
        free.push(new DateRange(cursor, range.startAt));
      }
      if (range.endAt > cursor) {
        cursor = range.endAt;
      }
    }
    if (cursor < this.endAt) {
      free.push(new DateRange(cursor, this.endAt));
    }
    return free;
  }
}
