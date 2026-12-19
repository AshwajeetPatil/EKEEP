// src/db/database.ts
import * as SQLite from 'expo-sqlite';

const DB_NAME = 'ekeep.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
let initPromise: Promise<void> | null = null;

// Open or reuse the single shared local database connection asynchronously
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync(DB_NAME).catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

// Initialize tables and performance indexes once sequentially
export async function initDatabase(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const db = await getDatabase();

  await db.execAsync(`
    PRAGMA journal_mode = WAL; -- Write-Ahead Logging for high-speed concurrent reads/writes

    CREATE TABLE IF NOT EXISTS ekeep_items (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      target_date TEXT NOT NULL,
      reminder_offsets TEXT NOT NULL, -- Stored as JSON string '[7, 1]'
      notes TEXT,
      
      -- Celebration fields
      celebration_type TEXT,
      original_year INTEGER,
      
      -- Household fields
      cycle_days INTEGER,
      window_max_days INTEGER,
      household_group TEXT,
      last_serviced_date TEXT,
      service_history TEXT,          -- Stored as delimited string 'entry1|entry2'

      -- Vehicle fields
      vehicle_type TEXT,
      purchase_date TEXT,
      odometer_km INTEGER,
      service_stages TEXT,           -- Stored as JSON array
      air_check_cycle_days INTEGER,
      air_check_next_date TEXT,
      puc_due_date TEXT,
      insurance_due_date TEXT,
      
      -- Pantry & LPG fields
      is_lpg INTEGER DEFAULT 0,      -- SQLite boolean: 0 = false, 1 = true
      installed_date TEXT,
      expected_burn_days INTEGER,
      has_backup INTEGER DEFAULT 0,
      cylinder_count INTEGER DEFAULT 2,
      spare_state TEXT DEFAULT 'full',
      spare_booked_date TEXT,
      track_expiry INTEGER DEFAULT 0,
      pantry_group TEXT,
      quantity TEXT,
      needs_restock INTEGER DEFAULT 0,
      stock_state TEXT DEFAULT 'fresh',
      last_cycle_days INTEGER,
      
      -- Subscription fields
      is_trial INTEGER DEFAULT 0,
      auto_renew INTEGER DEFAULT 1,
      no_billing_date INTEGER DEFAULT 0,
      cost REAL DEFAULT 0,
      currency TEXT DEFAULT 'INR',
      billing_cycle TEXT DEFAULT 'monthly',
      payment_method TEXT,
      cancel_url TEXT,
      
      -- Appointment fields
      appointment_time TEXT,
      location TEXT,
      
      notification_ids TEXT,
      is_archived INTEGER DEFAULT 0,
      created_at TEXT NOT NULL
    );

    -- Indexes: Prevent full table scans when rendering timeline lists
    CREATE INDEX IF NOT EXISTS idx_items_target_date ON ekeep_items(target_date ASC);
    CREATE INDEX IF NOT EXISTS idx_items_category ON ekeep_items(category);

    CREATE TABLE IF NOT EXISTS pantry_presets (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      group_name TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routine_items (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      routine_time TEXT NOT NULL,
      last_completed_date TEXT,
      notification_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shopping_extras (
      id TEXT PRIMARY KEY NOT NULL,
      title TEXT NOT NULL,
      quantity TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Safe migrations for existing local SQLite databases
  const alterColumns = [
    `ALTER TABLE ekeep_items ADD COLUMN has_backup INTEGER DEFAULT 0;`,
    `ALTER TABLE ekeep_items ADD COLUMN pantry_group TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN quantity TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN needs_restock INTEGER DEFAULT 0;`,
    `ALTER TABLE ekeep_items ADD COLUMN stock_state TEXT DEFAULT 'fresh';`,
    `ALTER TABLE ekeep_items ADD COLUMN last_cycle_days INTEGER;`,
    `ALTER TABLE ekeep_items ADD COLUMN currency TEXT DEFAULT 'INR';`,
    `ALTER TABLE ekeep_items ADD COLUMN notification_ids TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN cylinder_count INTEGER DEFAULT 2;`,
    `ALTER TABLE ekeep_items ADD COLUMN spare_state TEXT DEFAULT 'full';`,
    `ALTER TABLE ekeep_items ADD COLUMN spare_booked_date TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN track_expiry INTEGER DEFAULT 0;`,
    `ALTER TABLE ekeep_items ADD COLUMN window_max_days INTEGER;`,
    `ALTER TABLE ekeep_items ADD COLUMN household_group TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN vehicle_type TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN purchase_date TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN odometer_km INTEGER;`,
    `ALTER TABLE ekeep_items ADD COLUMN service_stages TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN air_check_cycle_days INTEGER;`,
    `ALTER TABLE ekeep_items ADD COLUMN air_check_next_date TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN puc_due_date TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN insurance_due_date TEXT;`,
    `ALTER TABLE ekeep_items ADD COLUMN billing_cycle TEXT DEFAULT 'monthly';`,
    `ALTER TABLE ekeep_items ADD COLUMN auto_renew INTEGER DEFAULT 1;`,
    `ALTER TABLE ekeep_items ADD COLUMN no_billing_date INTEGER DEFAULT 0;`,
  ];
  for (const sql of alterColumns) {
    try {
      await db.execAsync(sql);
    } catch {
      // Column already exists
    }
  }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}