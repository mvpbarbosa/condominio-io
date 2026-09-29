import { InvalidValueError } from '../domain-error';

export const DEFAULT_TIME_ZONE = 'America/Sao_Paulo';

// Fuso IANA. A validação usa o próprio Intl: um nome que ele não resolve não converte horário.
export class TimeZone {
  private constructor(readonly name: string) {}

  static create(input: string = DEFAULT_TIME_ZONE): TimeZone {
    const name = input.trim();
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: name });
    } catch {
      throw new InvalidValueError('timezone', 'fuso IANA desconhecido');
    }
    if (name.length === 0) {
      throw new InvalidValueError('timezone', 'fuso IANA desconhecido');
    }
    return new TimeZone(name);
  }

  toString(): string {
    return this.name;
  }

  toJSON(): string {
    return this.name;
  }
}
