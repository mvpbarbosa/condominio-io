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

// Faixa de horário sem data, em hora local. "24:00" fecha o dia inteiro; virar a meia-noite não é
// suportado, porque o horário de funcionamento é por dia da semana (RN-034).
export class TimeRange {
  private constructor(
    readonly startMinutes: number,
    readonly endMinutes: number,
  ) {}

  static create(startTime: string, endTime: string): TimeRange {
    const start = toMinutes('startTime', startTime);
    const end = toMinutes('endTime', endTime);
    if (end <= start) {
      throw new InvalidValueError('endTime', 'fim precisa ser depois do início');
    }
    return new TimeRange(start, end);
  }

  overlaps(other: TimeRange): boolean {
    return this.startMinutes < other.endMinutes && other.startMinutes < this.endMinutes;
  }

  get startTime(): string {
    return format(this.startMinutes);
  }

  get endTime(): string {
    return format(this.endMinutes);
  }
}
