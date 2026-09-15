// pre-commit: impede commit direto em master/dev e valida o nome da branch de trabalho.
import { execSync } from 'node:child_process';
import { fail, isValidWorkBranch, NAMING_HELP, PROTECTED_BRANCHES } from './branch-rules.mjs';

function git(args) {
  try {
    return execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return null;
  }
}

const branch = git('symbolic-ref --short HEAD');

// HEAD destacado (rebase, bisect): não há branch para validar.
if (!branch) process.exit(0);

if (PROTECTED_BRANCHES.includes(branch)) {
  const isRootCommit = git('rev-parse --verify HEAD') === null;
  // Única exceção: o commit inicial da base do projeto na master.
  if (branch === 'master' && isRootCommit) process.exit(0);
  fail(
    `Commit direto em "${branch}" não é permitido. Crie uma branch a partir de dev.\n${NAMING_HELP}`,
  );
}

if (!isValidWorkBranch(branch)) {
  fail(`Nome de branch inválido: "${branch}".\n${NAMING_HELP}`);
}
