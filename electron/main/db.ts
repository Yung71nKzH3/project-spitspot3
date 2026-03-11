import Database from 'better-sqlite3';
import path from 'node:path';
import { app } from 'electron';

const dbPath = path.join(app.getPath('userData'), 'spitspot.db');
const db = new Database(dbPath);

export function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tracks (
      id TEXT PRIMARY KEY,
      name TEXT,
      artist TEXT,
      artist_id TEXT,
      album TEXT,
      release_year TEXT,
      uri TEXT,
      image_url TEXT,
      bpm REAL,
      energy REAL,
      danceability REAL,
      valence REAL,
      acousticness REAL,
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      track_id TEXT,
      rating INTEGER,
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(track_id) REFERENCES tracks(id)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // Try to add new columns if the table already existed (super basic migration)
  const migrations = [
    "ALTER TABLE tracks ADD COLUMN artist_id TEXT DEFAULT ''",
    "ALTER TABLE tracks ADD COLUMN release_year TEXT DEFAULT ''",
    "ALTER TABLE tracks ADD COLUMN bpm REAL DEFAULT 0",
    "ALTER TABLE tracks ADD COLUMN energy REAL DEFAULT 0",
    "ALTER TABLE tracks ADD COLUMN danceability REAL DEFAULT 0",
    "ALTER TABLE tracks ADD COLUMN valence REAL DEFAULT 0",
    "ALTER TABLE tracks ADD COLUMN acousticness REAL DEFAULT 0"
  ];

  for (const sql of migrations) {
    try {
      db.exec(sql);
    } catch (e) {
      // Ignore "duplicate column name" errors
    }
  }
}

export default db;
