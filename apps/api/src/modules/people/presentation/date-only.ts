// Vínculo tem data sem hora (coluna date): a API troca sempre YYYY-MM-DD, em UTC.
export function toDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromDateOnly(value: string | undefined): Date | undefined {
  return value ? new Date(`${value.slice(0, 10)}T00:00:00.000Z`) : undefined;
}
