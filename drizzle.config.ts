
import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

// Charge explicitement les variables de .env.local
config({ path: '.env.local' });

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './src/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url:
      process.env.DATABASE_URL_UNPOOLED ??
      process.env.DATABASE_URL ??
      '',
  },
  strict: true,
  verbose: true,
});
