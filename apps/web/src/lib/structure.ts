// Gerador da grade de unidades da tela de Estrutura. A API recebe só a lista final de
// identificações; o padrão de numeração é escolha da tela.

export const MAX_UNITS_PER_BATCH = 1000;
const MAX_IDENTIFIER_LENGTH = 20;

export interface FloorPattern {
  firstFloor: number;
  lastFloor: number;
  perFloor: number;
}

export interface SequencePattern {
  from: number;
  to: number;
  prefix: string;
}

// Andar seguido da posição com dois dígitos: 1º andar, 3ª unidade = "103"; 12º andar = "1203".
export function floorRows({ firstFloor, lastFloor, perFloor }: FloorPattern): string[][] {
  const rows: string[][] = [];
  for (let floor = lastFloor; floor >= firstFloor; floor -= 1) {
    rows.push(
      Array.from(
        { length: perFloor },
        (_, index) => `${floor}${String(index + 1).padStart(2, '0')}`,
      ),
    );
  }
  return rows;
}

export function floorPatternError({ firstFloor, lastFloor, perFloor }: FloorPattern) {
  if (![firstFloor, lastFloor, perFloor].every(Number.isInteger)) return 'Use números inteiros.';
  if (firstFloor < 1 || lastFloor > 999) return 'Os andares vão de 1 a 999.';
  if (firstFloor > lastFloor) return 'O primeiro andar não pode passar do último.';
  if (perFloor < 1 || perFloor > 99) return 'Cada andar tem de 1 a 99 unidades.';
  return undefined;
}

export function sequenceIdentifiers({ from, to, prefix }: SequencePattern): string[] {
  const start = prefix.trim().replace(/\s+/g, ' ');
  return Array.from({ length: to - from + 1 }, (_, index) =>
    `${start ? `${start} ` : ''}${from + index}`.toUpperCase(),
  );
}

export function sequencePatternError({ from, to, prefix }: SequencePattern) {
  if (![from, to].every(Number.isInteger)) return 'Use números inteiros.';
  if (from < 1 || to < from) return 'A numeração começa em 1 e o fim não pode vir antes do início.';
  const longest = sequenceIdentifiers({ from: to, to, prefix })[0] ?? '';
  if (longest.length > MAX_IDENTIFIER_LENGTH) return 'A identificação passa de 20 caracteres.';
  return undefined;
}

export function batchError(identifiers: number, blocks: number): string | undefined {
  const total = identifiers * Math.max(blocks, 1);
  if (total === 0) return 'Nenhuma unidade para criar.';
  if (total > MAX_UNITS_PER_BATCH) {
    return `São ${total} unidades; crie no máximo ${MAX_UNITS_PER_BATCH} por vez.`;
  }
  return undefined;
}
