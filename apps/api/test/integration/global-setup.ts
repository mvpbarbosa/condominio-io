import { execSync } from 'node:child_process';
import { Client } from 'pg';
import { TEST_DATABASE_URL } from './support/database';

const TEST_DATABASE_NAME = /^[a-z0-9_]+_test$/;

// Guarda de segurança: a suíte limpa tabelas a cada teste, então só roda contra bancos cujo
// nome termina em `_test` — um DATABASE_URL_TEST apontado por engano para um banco real falha aqui.
function assertTestDatabase(url: URL): string {
  const database = url.pathname.replace(/^\//, '');
  if (!TEST_DATABASE_NAME.test(database)) {
    throw new Error(
      `DATABASE_URL_TEST deve apontar para um banco dedicado *_test (recebido: "${database}")`,
    );
  }
  return database;
}

async function ensureDatabaseExists(url: URL, database: string): Promise<void> {
  const maintenanceUrl = new URL(url.toString());
  maintenanceUrl.pathname = '/postgres';
  const client = new Client({ connectionString: maintenanceUrl.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      database,
    ]);
    // Nome já validado por TEST_DATABASE_NAME; CREATE DATABASE não aceita parâmetro.
    if (!rowCount) await client.query(`CREATE DATABASE "${database}"`);
  } finally {
    await client.end();
  }
}

// Aplica as migrations de forma não destrutiva (inclui o SQL manual de constraints), garantindo
// que os testes validem exatamente o que vai para produção. O isolamento entre testes vem do
// TRUNCATE em beforeEach. Se uma migration já aplicada for alterada durante o desenvolvimento,
// recrie o banco de teste manualmente (ver docs/09-local-setup.md).
export default async function setup(): Promise<void> {
  const url = new URL(TEST_DATABASE_URL);
  const database = assertTestDatabase(url);
  await ensureDatabaseExists(url, database);

  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
  });
}
