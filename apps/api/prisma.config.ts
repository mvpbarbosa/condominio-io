import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7: a URL do banco sai do schema e fica aqui (usada por migrate/studio).
// `generate` não precisa de banco, por isso DATABASE_URL é opcional neste arquivo.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
});
