import { InvalidValueError } from './domain-error';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_MINUTE = 60_000;

interface WallClock {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallClockIn(timeZone: string, instant: Date): WallClock {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts = Object.fromEntries(
    formatter
      .formatToParts(instant)
      .filter((part) => part.type !== 'literal')
      .map((part) => [part.type, Number(part.value)]),
  ) as Record<string, number>;
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

// Diferença, em minutos, entre a hora local do fuso e o UTC naquele instante.
function offsetMinutes(timeZone: string, instant: Date): number {
  const local = wallClockIn(timeZone, instant);
  const asUtc = Date.UTC(
    local.year,
    local.month - 1,
    local.day,
    local.hour,
    local.minute,
    local.second,
  );
  return Math.round((asUtc - instant.getTime()) / MS_PER_MINUTE);
}

export function assertDateOnly(field: string, value: string): string {
  if (!DATE_ONLY.test(value) || Number.isNaN(new Date(`${value}T00:00:00Z`).getTime())) {
    throw new InvalidValueError(field, 'data precisa estar em YYYY-MM-DD');
  }
  return value;
}

export function localDateIn(timeZone: string, instant: Date): string {
  const local = wallClockIn(timeZone, instant);
  const month = String(local.month).padStart(2, '0');
  const day = String(local.day).padStart(2, '0');
  return `${local.year}-${month}-${day}`;
}

// Data local sem hora, no formato das colunas date (meia-noite UTC daquele dia).
export function localDateOnly(timeZone: string, instant: Date): Date {
  return new Date(`${localDateIn(timeZone, instant)}T00:00:00.000Z`);
}

// 0 = domingo, igual ao weekday gravado em space_schedules.
export function weekdayOf(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}

// Converte hora local ("dia tal, 08:00 no fuso do condomínio") em instante. A segunda leitura do
// offset cobre a virada de horário de verão, quando o offset do palpite inicial não é o final.
export function zonedDateTimeToInstant(date: string, minutesOfDay: number, timeZone: string): Date {
  const [year, month, day] = date.split('-').map(Number);
  const wallClock = Date.UTC(year, month - 1, day, 0, minutesOfDay);
  const firstOffset = offsetMinutes(timeZone, new Date(wallClock));
  const guess = wallClock - firstOffset * MS_PER_MINUTE;
  const secondOffset = offsetMinutes(timeZone, new Date(guess));
  return new Date(wallClock - secondOffset * MS_PER_MINUTE);
}
