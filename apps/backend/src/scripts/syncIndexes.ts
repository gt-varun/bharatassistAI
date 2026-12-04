/**
 * Applies the PostgreSQL schema and indexes used by the backend.
 *
 *   pnpm --filter @bharatassist/backend sync-indexes
 */
import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import { logger } from '../utils/logger.js';

async function main(): Promise<void> {
  await connectDB();
  logger.info('PostgreSQL schema and indexes are up to date.');
  await disconnectDB();
}

main().catch(async (error) => {
  logger.error({ error }, 'PostgreSQL schema sync failed');
  await disconnectDB().catch(() => undefined);
  process.exit(1);
});
