// pre-push: master/dev só recebem código via PR. O push só é aceito para CRIAR essas
// branches no remoto (bootstrap do repositório); atualizações e remoções são bloqueadas.
import { fail, isValidWorkBranch, NAMING_HELP, PROTECTED_BRANCHES } from './branch-rules.mjs';

const ZERO_SHA = /^0+$/;

const input = await new Promise((resolve) => {
  let data = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => (data += chunk));
  process.stdin.on('end', () => resolve(data));
});

for (const line of input.split('\n').filter(Boolean)) {
  const [, localSha, remoteRef, remoteSha] = line.trim().split(/\s+/);
  if (!remoteRef?.startsWith('refs/heads/')) continue;

  const branch = remoteRef.slice('refs/heads/'.length);

  if (PROTECTED_BRANCHES.includes(branch)) {
    if (ZERO_SHA.test(localSha)) fail(`Remover "${branch}" do remoto não é permitido.`);
    if (!ZERO_SHA.test(remoteSha)) {
      fail(`Push direto para "${branch}" não é permitido. Abra um Pull Request.`);
    }
    continue;
  }

  if (!ZERO_SHA.test(localSha) && !isValidWorkBranch(branch)) {
    fail(`Nome de branch inválido: "${branch}".\n${NAMING_HELP}`);
  }
}
