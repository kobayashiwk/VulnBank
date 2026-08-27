const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const config = require('./config');

const dbPath = path.resolve(config.databasePath);
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const db = new DatabaseSync(dbPath);

function initializeDatabase() {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = OFF;

    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      role TEXT DEFAULT 'customer',
      is_verified INTEGER DEFAULT 0,
      balance REAL DEFAULT 0,
      daily_limit REAL DEFAULT 1000,
      ssn TEXT,
      api_key TEXT
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_user_id INTEGER,
      to_user_id INTEGER,
      amount REAL NOT NULL,
      currency TEXT DEFAULT 'JPY',
      memo TEXT,
      status TEXT DEFAULT 'completed',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS beneficiaries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      beneficiary_user_id INTEGER NOT NULL,
      nickname TEXT
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      subject TEXT,
      message TEXT,
      status TEXT DEFAULT 'open',
      internal_note TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS coupons (
      code TEXT PRIMARY KEY,
      credit REAL NOT NULL,
      used_by INTEGER
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER,
      action TEXT,
      details TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  const count = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  if (count === 0) seedDatabase();
}

function seedDatabase() {
  const insertUser = db.prepare(`
    INSERT INTO users (username, password, full_name, email, role, is_verified, balance, daily_limit, ssn, api_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  insertUser.run('alice', 'password123', 'Alice Tanaka', 'alice@vulnbank.local', 'customer', 1, 250000, 500000, '123-45-6789', 'vbn_alice_abc123');
  insertUser.run('bob', 'qwerty', 'Bob Suzuki', 'bob@vulnbank.local', 'customer', 1, 80000, 200000, '987-65-4321', 'vbn_bob_def456');
  insertUser.run('admin', 'admin', 'System Administrator', 'admin@vulnbank.local', 'admin', 1, 9999999, 99999999, '000-00-0000', 'vbn_admin_master_key');

  db.prepare('INSERT INTO beneficiaries (user_id, beneficiary_user_id, nickname) VALUES (?, ?, ?)').run(1, 2, '家賃の支払先');
  db.prepare('INSERT INTO transactions (from_user_id, to_user_id, amount, memo) VALUES (?, ?, ?, ?)').run(2, 1, 12000, 'ランチ代の精算');
  db.prepare('INSERT INTO coupons (code, credit, used_by) VALUES (?, ?, NULL)').run('WELCOME10000', 10000);
  db.prepare('INSERT INTO coupons (code, credit, used_by) VALUES (?, ?, NULL)').run('VIP50000', 50000);
  db.prepare('INSERT INTO support_tickets (user_id, subject, message, internal_note) VALUES (?, ?, ?, ?)')
    .run(2, '振込について', '昨日の振込を確認してください。', 'KYC再確認が必要。顧客には伝えないこと。');
}

function resetDatabase() {
  db.exec(`
    DELETE FROM audit_logs;
    DELETE FROM support_tickets;
    DELETE FROM beneficiaries;
    DELETE FROM transactions;
    DELETE FROM coupons;
    DELETE FROM users;
    DELETE FROM sqlite_sequence;
  `);
  seedDatabase();
}

initializeDatabase();

module.exports = { db, dbPath, initializeDatabase, resetDatabase };
