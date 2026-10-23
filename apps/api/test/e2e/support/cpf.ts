// CPF com dígitos verificadores válidos a partir de uma semente qualquer.
export function cpfFrom(seed: string): string {
  const base = seed.padStart(9, '7').slice(-9).split('').map(Number);
  if (base.every((digit) => digit === base[0])) base[0] = (base[0] + 1) % 10;
  const check = (digits: number[]) => {
    const sum = digits.reduce(
      (total, digit, index) => total + digit * (digits.length + 1 - index),
      0,
    );
    const rest = (sum * 10) % 11;
    return rest === 10 ? 0 : rest;
  };
  const first = check(base);
  return [...base, first, check([...base, first])].join('');
}

let sequence = 0;

// Todo convite exige CPF, e o mesmo CPF liga o convite à pessoa que já existe (RN-007): cada
// convite de teste precisa de um CPF que nenhum outro arquivo, rodando em paralelo, use.
export function uniqueCpf(): string {
  sequence += 1;
  return cpfFrom(`${process.pid % 100}${Date.now() % 100_000}${sequence % 100}`.padStart(9, '0'));
}
