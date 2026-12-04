import { Pool, type PoolClient } from 'pg';
import { logger } from '../utils/logger.js';

let pool: Pool | null = null;
let connected = false;

export function getPool(): Pool {
  if (!pool) throw new Error('PostgreSQL is not connected. Call connectDB() first.');
  return pool;
}

export function isDatabaseConnected(): boolean {
  return connected;
}

export async function withTransaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Creates the local relational store and indexes used by BharatAssist. */
async function ensureSchema(): Promise<void> {
  const database = getPool();
  const collections = [
    'users', 'schemes', 'citizenProfiles', 'savedSchemes', 'eligibilityResults',
    'documentChecklists', 'conversations', 'schemeEmbeddings', 'extractionCorrections',
    'knowledgeUpdateLog', 'schemeVersions', 'sourceSnapshots'
  ];
  for (const collection of collections) {
    await database.query(`CREATE TABLE IF NOT EXISTS "${collection}" (
      id VARCHAR(24) PRIMARY KEY,
      document JSONB NOT NULL,
      user_id VARCHAR(24),
      scheme_id VARCHAR(24),
      slug TEXT,
      phone TEXT,
      email TEXT,
      log_entry_id VARCHAR(24),
      version_number INTEGER,
      source_url TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )`);
    for (const [column, type] of [['user_id', 'VARCHAR(24)'], ['scheme_id', 'VARCHAR(24)'], ['slug', 'TEXT'], ['phone', 'TEXT'], ['email', 'TEXT'], ['log_entry_id', 'VARCHAR(24)'], ['version_number', 'INTEGER'], ['source_url', 'TEXT']] as const) {
      await database.query(`ALTER TABLE "${collection}" ADD COLUMN IF NOT EXISTS ${column} ${type}`);
    }
    await database.query(`CREATE INDEX IF NOT EXISTS "${collection}_document_gin_idx" ON "${collection}" USING GIN (document jsonb_path_ops)`);
  }
  await database.query(`UPDATE users SET phone = document->>'phone', email = document->>'email' WHERE phone IS NULL OR email IS NULL`);
  for (const collection of ['citizenProfiles', 'savedSchemes', 'eligibilityResults', 'documentChecklists', 'conversations', 'knowledgeUpdateLog', 'schemeEmbeddings', 'schemeVersions', 'extractionCorrections']) {
    await database.query(`UPDATE "${collection}" SET user_id = document->>'userId', scheme_id = document->>'schemeId', log_entry_id = document->>'logEntryId' WHERE user_id IS NULL OR scheme_id IS NULL OR log_entry_id IS NULL`);
  }
  await database.query(`UPDATE schemes SET slug = document->>'slug' WHERE slug IS NULL`);
  await database.query(`UPDATE "schemeVersions" SET version_number = NULLIF(document->>'versionNumber', '')::INTEGER WHERE version_number IS NULL`);
  await database.query(`UPDATE "sourceSnapshots" SET source_url = document->>'sourceUrl' WHERE source_url IS NULL`);
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS users_phone_column_unique_idx ON users (phone) WHERE phone IS NOT NULL');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS users_email_column_unique_idx ON users (email) WHERE email IS NOT NULL');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS schemes_slug_column_unique_idx ON schemes (slug)');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS profiles_user_column_unique_idx ON "citizenProfiles" (user_id)');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS saved_user_scheme_column_unique_idx ON "savedSchemes" (user_id, scheme_id)');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS checklist_user_scheme_column_unique_idx ON "documentChecklists" (user_id, scheme_id)');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS eligibility_user_scheme_column_unique_idx ON "eligibilityResults" (user_id, scheme_id)');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS source_snapshot_url_column_unique_idx ON "sourceSnapshots" (source_url)');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS scheme_embedding_column_unique_idx ON "schemeEmbeddings" (scheme_id)');
  await database.query('CREATE UNIQUE INDEX IF NOT EXISTS scheme_version_number_column_unique_idx ON "schemeVersions" (scheme_id, version_number)');
  await database.query(`DO $$ BEGIN ALTER TABLE "citizenProfiles" ADD CONSTRAINT profiles_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "savedSchemes" ADD CONSTRAINT saved_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "savedSchemes" ADD CONSTRAINT saved_scheme_fk FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "eligibilityResults" ADD CONSTRAINT eligibility_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "eligibilityResults" ADD CONSTRAINT eligibility_scheme_fk FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "documentChecklists" ADD CONSTRAINT checklist_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "documentChecklists" ADD CONSTRAINT checklist_scheme_fk FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE conversations ADD CONSTRAINT conversations_user_fk FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "schemeEmbeddings" ADD CONSTRAINT embeddings_scheme_fk FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "schemeVersions" ADD CONSTRAINT versions_scheme_fk FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "extractionCorrections" ADD CONSTRAINT correction_scheme_fk FOREIGN KEY (scheme_id) REFERENCES schemes(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
  await database.query(`DO $$ BEGIN ALTER TABLE "extractionCorrections" ADD CONSTRAINT correction_log_fk FOREIGN KEY (log_entry_id) REFERENCES "knowledgeUpdateLog"(id) ON DELETE CASCADE; EXCEPTION WHEN duplicate_object THEN NULL; END $$`);
}

export async function connectDB(uri = process.env.DATABASE_URL): Promise<Pool> {
  if (!uri) throw new Error('DATABASE_URL must point to the local PostgreSQL database.');
  if (pool && connected) return pool;

  pool = new Pool({ connectionString: uri, max: 10, idleTimeoutMillis: 30_000 });
  try {
    await pool.query('SELECT 1');
    await ensureSchema();
    connected = true;
    logger.info('PostgreSQL connected and BharatAssist schema is ready');
    return pool;
  } catch (error) {
    connected = false;
    await pool.end().catch(() => undefined);
    pool = null;
    logger.error({ error }, 'PostgreSQL connection error');
    throw error;
  }
}

export async function disconnectDB(): Promise<void> {
  if (pool) await pool.end();
  pool = null;
  connected = false;
  logger.info('PostgreSQL disconnected');
}
