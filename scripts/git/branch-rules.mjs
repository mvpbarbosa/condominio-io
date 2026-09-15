// Regras de branch compartilhadas pelos hooks — ver docs/08-engineering-workflow.md
export const PROTECTED_BRANCHES = ['master', 'dev'];

export const BRANCH_PREFIXES = [
  'feat',
  'fix',
  'docs',
  'style',
  'refactor',
  'perf',
  'test',
  'build',
  'ci',
  'chore',
  'revert',
];

const BRANCH_PATTERN = new RegExp(`^(${BRANCH_PREFIXES.join('|')})/[a-z0-9]+(?:[-.][a-z0-9]+)*$`);

export function isValidWorkBranch(name) {
  return BRANCH_PATTERN.test(name);
}

export function fail(message) {
  console.error(`\n✖ ${message}\n`);
  process.exit(1);
}

export const NAMING_HELP = `Use <prefixo>/<descricao-em-kebab-case>, prefixos: ${BRANCH_PREFIXES.join(', ')}.
Ex.: feat/reservation-approval, fix/tenant-guard-idor`;
