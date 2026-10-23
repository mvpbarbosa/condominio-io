import { InvalidValueError } from '../domain-error';

const TIME = /^([01]\d|2[0-4]):([0-5]\d)$/;
const MINUTES_PER_DAY = 1440;

function toMinutes(field: string, value: string): number {
  const match = TIME.exec(value);
  if (!match) {
    throw new InvalidValueError(field, 'horário precisa estar em HH:MM');
  }
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  if (minutes > MINUTES_PER_DAY) {
    throw new InvalidValueError(field, 'horário além de 24:00');
  }
  return minutes;
}

function format(minutes: number): string {
  const hours = String(Math.floor(minutes / 60)).padStart(2, '0');
  return `${hours}:${String(minutes % 60).padStart(2, '0')}`;
}

// Faixa de horário sem data, em hora local, que começa no dia da semana a que pertence. "24:00"
// fecha o dia; fim antes do início termina no dia seguinte, como o salão de sábado do meio-dia às
// 2h de domingo (ADR-0033). A faixa nunca passa de 24 horas.
export class TimeRange {
  private constructor(
    readonly startMinutes: number,
    // Pode passar de 1440: os minutos depois da meia-noite contam a partir do dia de início.
    readonly endMinutes: number,
  ) {}

  static create(startTime: string, endTime: string): TimeRange {
    const start = toMinutes('startTime', startTime);
    const end = toMinutes('endTime', endTime);
    if (start === MINUTES_PER_DAY) {
      throw new InvalidValueError('startTime', 'início vai até 23:59');
    }
    if (end === start) {
      throw new InvalidValueError('endTime', 'fim precisa ser diferente do início');
    }
    return new TimeRange(start, end < start ? end + MINUTES_PER_DAY : end);
  }

  overlaps(other: TimeRange): boolean {
    return this.startMinutes < other.endMinutes && other.startMinutes < this.endMinutes;
  }

  get crossesMidnight(): boolean {
    return this.endMinutes > MINUTES_PER_DAY;
  }

  get durationMinutes(): number {
    return this.endMinutes - this.startMinutes;
  }

  get startTime(): string {
    return format(this.startMinutes);
  }

  get endTime(): string {
    return format(this.crossesMidnight ? this.endMinutes - MINUTES_PER_DAY : this.endMinutes);
  }
}
