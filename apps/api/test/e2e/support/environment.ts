import { execSync } from 'node:child_process';
import path from 'node:path';
import { Client } from 'pg';

// Banco e Redis só do E2E. O seed apaga e recria os tenants do E2E, e a fila do Redis é disputada
// por toda API ligada nele: com os padrões de desenvolvimento, uma API de dev aberta consumia os
// jobs do E2E contra o próprio banco, e a notificação esperada pelo teste nunca chegava.
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  'postgresql://condominio:condominio@localhost:5432/condominio_e2e';
export const E2E_REDIS_URL = process.env.E2E_REDIS_URL ?? 'redis://localhost:6379/1';

const E2E_DATABASE_NAME = /^[a-z0-9_]+_e2e$/;

async function ensureDatabaseExists(url: URL, database: string): Promise<void> {
  const maintenanceUrl = new URL(url.toString());
  maintenanceUrl.pathname = '/postgres';
  const client = new Client({ connectionString: maintenanceUrl.toString() });
  await client.connect();
  try {
    const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [
      database,
    ]);
    // Nome já validado por E2E_DATABASE_NAME; CREATE DATABASE não aceita parâmetro.
    if (!rowCount) await client.query(`CREATE DATABASE "${database}"`);
  } finally {
    await client.end();
  }
}

// Mesma guarda do banco de integração: um E2E_DATABASE_URL apontado por engano para um banco real
// falha antes de o seed apagar qualquer coisa.
export async function prepareE2EDatabase(): Promise<void> {
  const url = new URL(E2E_DATABASE_URL);
  const database = url.pathname.replace(/^\//, '');
  if (!E2E_DATABASE_NAME.test(database)) {
    throw new Error(
      `E2E_DATABASE_URL deve apontar para um banco dedicado *_e2e (recebido: "${database}")`,
    );
  }
  await ensureDatabaseExists(url, database);
  execSync('npx prisma migrate deploy', {
    stdio: 'inherit',
    cwd: path.resolve(__dirname, '../../..'),
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  });
}

// Caixa de email dos E2E (mail-sink.mjs): a API envia por SMTP para ela, e os testes leem por HTTP.
export const E2E_MAIL_SMTP_PORT = Number(process.env.E2E_MAIL_SMTP_PORT ?? 2525);
export const E2E_MAIL_HTTP_PORT = Number(process.env.E2E_MAIL_HTTP_PORT ?? 2526);

export const MAIL_SINK_SERVER = {
  command: `node ${path.resolve(__dirname, 'mail-sink.mjs')}`,
  url: `http://127.0.0.1:${E2E_MAIL_HTTP_PORT}/health`,
  reuseExistingServer: false,
  timeout: 30_000,
  env: {
    MAIL_SINK_SMTP_PORT: String(E2E_MAIL_SMTP_PORT),
    MAIL_SINK_HTTP_PORT: String(E2E_MAIL_HTTP_PORT),
  },
};

export const API_MAIL_ENV = {
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(E2E_MAIL_SMTP_PORT),
};
