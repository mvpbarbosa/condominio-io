import { execSync } from 'node:child_process';
import { TEST_DATABASE_URL } from './support/database';

// Recria o banco de testes aplicando todas as migrations (inclui o SQL manual de constraints),
// garantindo que os testes validem exatamente o que vai para produção.
export default function setup(): void {
  execSync('npx prisma migrate reset --force', {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: TEST_DATABASE_URL },
  });
}
