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
      album TEXT,
      uri TEXT,
      image_url TEXT,
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      track_id TEXT,
      rating INTEGER,
      comment TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(track_id) REFERENCES tracks(id)
    );

    CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
    CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album);
    CREATE INDEX IF NOT EXISTS idx_reviews_track_id ON reviews(track_id);

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );

    CREATE TABLE IF NOT EXISTS playlists (
      id TEXT PRIMARY KEY,
      name TEXT,
      description TEXT,
      owner_name TEXT,
      tracks_count INTEGER,
      is_public INTEGER DEFAULT 0,
      is_collaborative INTEGER DEFAULT 0,
      snapshot_id TEXT,
      image_url TEXT,
      uri TEXT
    );

    CREATE TABLE IF NOT EXISTS playlist_tracks (
      playlist_id TEXT,
      track_id TEXT,
      added_at DATETIME,
      PRIMARY KEY (playlist_id, track_id)
    );

    CREATE TABLE IF NOT EXISTS saved_recipes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      query TEXT NOT NULL,
      is_preset INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS staged_playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      description TEXT,
      spotify_id TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS staged_playlist_tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      staged_playlist_id INTEGER,
      track_id TEXT,
      position INTEGER,
      added_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (staged_playlist_id) REFERENCES staged_playlists(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_staged_tracks ON staged_playlist_tracks(staged_playlist_id, position);

    CREATE TABLE IF NOT EXISTS tracked_artists (
      artist_name TEXT PRIMARY KEY,
      spotify_id TEXT,
      image_url TEXT,
      last_scanned_at DATETIME,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `);

  migrateTrackColumns();
  seedDefaultRecipes();
}

function migrateTrackColumns() {
  const existingCols = new Set<string>();
  const rows = db.prepare('PRAGMA table_info(tracks)').all() as Array<{ name: string }>;
  for (const row of rows) {
    existingCols.add(row.name);
  }

  const columnsToAdd: Array<{ name: string; type: string }> = [
    { name: 'artists_json', type: 'TEXT' },
    { name: 'album_id', type: 'TEXT' },
    { name: 'album_type', type: "TEXT DEFAULT 'album'" },
    { name: 'track_number', type: 'INTEGER DEFAULT 1' },
    { name: 'disc_number', type: 'INTEGER DEFAULT 1' },
    { name: 'release_date', type: 'TEXT' },
    { name: 'release_year', type: 'INTEGER' },
    { name: 'duration_ms', type: 'INTEGER' },
    { name: 'popularity', type: 'INTEGER' },
    { name: 'explicit', type: 'INTEGER DEFAULT 0' },
    { name: 'tempo', type: 'REAL' },
    { name: 'danceability', type: 'REAL' },
    { name: 'energy', type: 'REAL' },
    { name: 'valence', type: 'REAL' },
    { name: 'acousticness', type: 'REAL' },
    { name: 'instrumentalness', type: 'REAL' },
    { name: 'liveness', type: 'REAL' },
    { name: 'speechiness', type: 'REAL' },
    { name: 'loudness', type: 'REAL' },
    { name: 'key', type: 'INTEGER' },
    { name: 'mode', type: 'INTEGER' },
    { name: 'time_signature', type: 'INTEGER' },
    { name: 'genres', type: 'TEXT' },
  ];

  for (const col of columnsToAdd) {
    if (!existingCols.has(col.name)) {
      try {
        db.exec(`ALTER TABLE tracks ADD COLUMN ${col.name} ${col.type}`);
      } catch (err) {
        console.warn(`Could not add column ${col.name} to tracks:`, err);
      }
    }
  }

  try {
    const reviewCols = new Set(
      (db.prepare('PRAGMA table_info(reviews)').all() as Array<{ name: string }>).map((c) => c.name)
    );
    if (!reviewCols.has('updated_at')) {
      db.exec('ALTER TABLE reviews ADD COLUMN updated_at DATETIME DEFAULT CURRENT_TIMESTAMP');
    }
  } catch (err) {
    console.warn('Could not migrate reviews table:', err);
  }
}

function seedDefaultRecipes() {
  const countRow = db.prepare('SELECT COUNT(*) as count FROM saved_recipes WHERE is_preset = 1').get() as { count: number };
  if (countRow.count > 0) return;

  const presets = [
    {
      name: 'High Energy Running / Workout (130+ BPM)',
      description: 'Upbeat, high-tempo tracks over 130 BPM with maximum energy for running or gym sessions.',
      query: `SELECT name, artist, album, ROUND(tempo, 0) as bpm, ROUND(energy * 100, 0) as energy_pct, uri
FROM tracks 
WHERE tempo >= 130 AND energy >= 0.70
ORDER BY tempo DESC 
LIMIT 50`,
    },
    {
      name: 'Late-Night Melancholy & Chill',
      description: 'Slow-tempo, acoustic, or low-valence ambient tracks for night walks and reading.',
      query: `SELECT name, artist, album, ROUND(valence, 2) as mood, ROUND(acousticness, 2) as acoustic, uri
FROM tracks 
WHERE valence <= 0.40 AND energy <= 0.55
ORDER BY valence ASC 
LIMIT 40`,
    },
    {
      name: 'Peak Dancefloor Groove',
      description: 'Tracks with 75%+ danceability rating designed to get feet moving.',
      query: `SELECT name, artist, album, ROUND(danceability * 100, 0) as dance_pct, ROUND(tempo, 0) as bpm, uri
FROM tracks 
WHERE danceability >= 0.75
ORDER BY danceability DESC 
LIMIT 50`,
    },
    {
      name: '90s Nostalgia Mastercut',
      description: 'All your saved favorites originally released between 1990 and 1999.',
      query: `SELECT name, artist, album, release_year, uri
FROM tracks 
WHERE release_year >= 1990 AND release_year <= 1999
ORDER BY release_year ASC 
LIMIT 50`,
    },
    {
      name: 'Underrated Hidden Gems',
      description: 'Lesser-known tracks in your library with low Spotify global popularity.',
      query: `SELECT name, artist, album, popularity, uri
FROM tracks 
WHERE popularity <= 35
ORDER BY popularity ASC 
LIMIT 50`,
    },
  ];

  const stmt = db.prepare(`
    INSERT INTO saved_recipes (name, description, query, is_preset)
    VALUES (?, ?, ?, 1)
  `);

  for (const preset of presets) {
    stmt.run(preset.name, preset.description, preset.query);
  }
}

export function getSetting(key: string): string | null {
  try {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row ? row.value : null;
  } catch (error) {
    console.error(`Error getting setting "${key}":`, error);
    return null;
  }
}

export function setSetting(key: string, value: string): void {
  try {
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
  } catch (error) {
    console.error(`Error setting "${key}":`, error);
  }
}

export function deleteSetting(key: string): void {
  try {
    db.prepare('DELETE FROM settings WHERE key = ?').run(key);
  } catch (error) {
    console.error(`Error deleting setting "${key}":`, error);
  }
}

export function getArtistsSummary() {
  const query = `
    SELECT 
      t.artist,
      COUNT(t.id) as track_count,
      COUNT(DISTINCT t.album) as album_count,
      MAX(t.image_url) as image_url,
      ROUND(AVG(r.rating), 1) as avg_rating,
      COUNT(r.rating) as reviewed_count,
      CASE WHEN ta.artist_name IS NOT NULL THEN 1 ELSE 0 END as is_tracked,
      ta.last_scanned_at
    FROM tracks t
    LEFT JOIN reviews r ON t.id = r.track_id
    LEFT JOIN tracked_artists ta ON t.artist = ta.artist_name
    GROUP BY t.artist
    ORDER BY is_tracked DESC, track_count DESC, t.artist ASC
  `;
  return db.prepare(query).all();
}

export function toggleTrackedArtist(artistName: string, spotifyId?: string, imageUrl?: string) {
  const existing = db.prepare('SELECT artist_name FROM tracked_artists WHERE artist_name = ?').get(artistName);
  if (existing) {
    db.prepare('DELETE FROM tracked_artists WHERE artist_name = ?').run(artistName);
    return { isTracked: false };
  } else {
    db.prepare(`
      INSERT INTO tracked_artists (artist_name, spotify_id, image_url)
      VALUES (?, ?, ?)
    `).run(artistName, spotifyId || null, imageUrl || null);
    return { isTracked: true };
  }
}

export function updateArtistScannedAt(artistName: string) {
  const existing = db.prepare('SELECT artist_name FROM tracked_artists WHERE artist_name = ?').get(artistName);
  if (existing) {
    db.prepare('UPDATE tracked_artists SET last_scanned_at = CURRENT_TIMESTAMP WHERE artist_name = ?').run(artistName);
  } else {
    db.prepare(`
      INSERT INTO tracked_artists (artist_name, last_scanned_at)
      VALUES (?, CURRENT_TIMESTAMP)
    `).run(artistName);
  }
}

export function getTrackedArtists() {
  const query = `
    SELECT 
      ta.artist_name as artist,
      ta.spotify_id,
      ta.image_url,
      ta.last_scanned_at,
      COUNT(t.id) as track_count,
      COUNT(DISTINCT t.album) as album_count
    FROM tracked_artists ta
    LEFT JOIN tracks t ON ta.artist_name = t.artist
    GROUP BY ta.artist_name
    ORDER BY ta.created_at DESC
  `;
  return db.prepare(query).all();
}

export function getArtistReleases(artistName: string) {
  const query = `
    SELECT 
      t.*,
      r.rating as user_rating,
      r.comment as user_comment
    FROM tracks t
    LEFT JOIN reviews r ON t.id = r.track_id
    WHERE t.artist = ?
    ORDER BY 
      CASE LOWER(COALESCE(t.album_type, 'album'))
        WHEN 'album' THEN 1
        WHEN 'single' THEN 2
        WHEN 'compilation' THEN 3
        ELSE 4
      END,
      t.release_year DESC,
      t.album ASC,
      t.disc_number ASC,
      t.track_number ASC
  `;
  return db.prepare(query).all(artistName);
}

export function getTrackWithReview(trackId: string) {
  try {
    const query = `
      SELECT 
        t.*,
        r.rating as user_rating,
        r.comment as user_comment,
        r.created_at as review_created_at
      FROM tracks t
      LEFT JOIN reviews r ON t.id = r.track_id
      WHERE t.id = ?
    `;
    return db.prepare(query).get(trackId) || null;
  } catch (err) {
    console.error('getTrackWithReview error:', err);
    try {
      return db.prepare('SELECT * FROM tracks WHERE id = ?').get(trackId) || null;
    } catch {
      return null;
    }
  }
}

export function saveTrackReview(trackId: string, rating: number, comment?: string) {
  // If rating is 0 or negative and no comment, remove the review
  if (rating <= 0 && (!comment || !comment.trim())) {
    db.prepare('DELETE FROM reviews WHERE track_id = ?').run(trackId);
    return { success: true, deleted: true };
  }

  // Check if review exists for this track
  const existing = db.prepare('SELECT id FROM reviews WHERE track_id = ?').get(trackId) as { id: number } | undefined;
  if (existing) {
    const stmt = db.prepare(`
      UPDATE reviews 
      SET rating = ?, comment = ?, updated_at = CURRENT_TIMESTAMP
      WHERE track_id = ?
    `);
    stmt.run(rating, comment || '', trackId);
    return { success: true, id: existing.id, updated: true };
  } else {
    const stmt = db.prepare(`
      INSERT INTO reviews (track_id, rating, comment)
      VALUES (?, ?, ?)
    `);
    const info = stmt.run(trackId, rating, comment || '');
    return { success: true, id: info.lastInsertRowid, updated: false };
  }
}

export function getTopRatedTracks(limit: number = 50, artistName?: string) {
  let query = `
    SELECT 
      t.*,
      r.rating as user_rating,
      r.comment as user_comment,
      r.created_at as review_created_at
    FROM tracks t
    INNER JOIN reviews r ON t.id = r.track_id
    WHERE r.rating IS NOT NULL AND r.rating > 0
  `;
  const params: any[] = [];
  if (artistName) {
    query += ' AND t.artist = ?';
    params.push(artistName);
  }
  query += ' ORDER BY r.rating DESC, t.popularity DESC, t.name ASC LIMIT ?';
  params.push(limit);
  return db.prepare(query).all(...params);
}

export function getAlbumTracks(artistName: string, albumName: string) {
  const query = `
    SELECT 
      t.*,
      r.rating as user_rating,
      r.comment as user_comment
    FROM tracks t
    LEFT JOIN reviews r ON t.id = r.track_id
    WHERE t.artist = ? AND t.album = ?
    ORDER BY t.disc_number ASC, t.track_number ASC
  `;
  return db.prepare(query).all(artistName, albumName);
}

// ---------------- STAGED PLAYLISTS WORKBENCH ENGINE ----------------

export function getActiveStagedPlaylist() {
  let activeIdStr = getSetting('active_staged_playlist_id');
  let activeId = activeIdStr ? parseInt(activeIdStr, 10) : null;

  let playlist: any = null;
  if (activeId) {
    playlist = db.prepare('SELECT * FROM staged_playlists WHERE id = ?').get(activeId);
  }

  // If no active playlist or deleted, find first or create default
  if (!playlist) {
    const first = db.prepare('SELECT * FROM staged_playlists ORDER BY id ASC LIMIT 1').get() as any;
    if (first) {
      playlist = first;
      setSetting('active_staged_playlist_id', first.id.toString());
    } else {
      const res = db.prepare(`
        INSERT INTO staged_playlists (name, description)
        VALUES ('Master Playlist Workbench', 'Active staging bench for crafting and mixing tracks across artists & queries')
      `).run();
      const newId = res.lastInsertRowid;
      setSetting('active_staged_playlist_id', newId.toString());
      playlist = db.prepare('SELECT * FROM staged_playlists WHERE id = ?').get(newId);
    }
  }

  // Fetch all staged tracks joined with tracks table in exact position order
  const tracks = db.prepare(`
    SELECT 
      t.*,
      spt.id as staging_row_id,
      spt.position,
      spt.added_at as staged_at,
      r.rating as user_rating
    FROM staged_playlist_tracks spt
    JOIN tracks t ON spt.track_id = t.id
    LEFT JOIN reviews r ON t.id = r.track_id
    WHERE spt.staged_playlist_id = ?
    ORDER BY spt.position ASC
  `).all(playlist.id);

  return { playlist, tracks };
}

export function getAllStagedPlaylists() {
  return db.prepare(`
    SELECT 
      sp.*,
      COUNT(spt.id) as track_count
    FROM staged_playlists sp
    LEFT JOIN staged_playlist_tracks spt ON sp.id = spt.staged_playlist_id
    GROUP BY sp.id
    ORDER BY sp.updated_at DESC
  `).all();
}

export function createStagedPlaylist(name: string, description = '', spotifyId?: string) {
  const stmt = db.prepare(`
    INSERT INTO staged_playlists (name, description, spotify_id)
    VALUES (?, ?, ?)
  `);
  const info = stmt.run(name.trim() || 'New Master Playlist', description.trim(), spotifyId || null);
  const newId = info.lastInsertRowid;
  setSetting('active_staged_playlist_id', newId.toString());
  return getActiveStagedPlaylist();
}

export function setActiveStagedPlaylist(id: number) {
  setSetting('active_staged_playlist_id', id.toString());
  return getActiveStagedPlaylist();
}

export function updateStagedPlaylistDetails(id: number, name: string, description: string) {
  db.prepare(`
    UPDATE staged_playlists 
    SET name = ?, description = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(name, description, id);
  return getActiveStagedPlaylist();
}

export function addTracksToStagedPlaylist(playlistId: number, trackIds: string[], allowDuplicates = false) {
  if (!trackIds || trackIds.length === 0) return getActiveStagedPlaylist();

  // Get current max position
  const maxPosRow = db.prepare(`
    SELECT COALESCE(MAX(position), 0) as max_pos 
    FROM staged_playlist_tracks 
    WHERE staged_playlist_id = ?
  `).get(playlistId) as { max_pos: number };

  let nextPos = maxPosRow.max_pos + 1;

  // Get existing track IDs to avoid duplicates if required
  const existingSet = new Set<string>();
  if (!allowDuplicates) {
    const existing = db.prepare(`
      SELECT track_id FROM staged_playlist_tracks WHERE staged_playlist_id = ?
    `).all(playlistId) as Array<{ track_id: string }>;
    for (const row of existing) {
      existingSet.add(row.track_id);
    }
  }

  const insertStmt = db.prepare(`
    INSERT INTO staged_playlist_tracks (staged_playlist_id, track_id, position)
    VALUES (?, ?, ?)
  `);

  const addBatch = db.transaction((ids: string[]) => {
    let added = 0;
    for (const tid of ids) {
      if (!tid) continue;
      // Clean spotify uri if passed
      const cleanId = tid.replace('spotify:track:', '');
      if (!allowDuplicates && existingSet.has(cleanId)) {
        continue;
      }
      insertStmt.run(playlistId, cleanId, nextPos++);
      existingSet.add(cleanId);
      added++;
    }
    return added;
  });

  const addedCount = addBatch(trackIds);

  db.prepare('UPDATE staged_playlists SET updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(playlistId);

  return { ...getActiveStagedPlaylist(), addedCount };
}

export function removeTrackFromStagedPlaylist(playlistId: number, trackId: string) {
  const cleanId = trackId.replace('spotify:track:', '');
  db.prepare(`
    DELETE FROM staged_playlist_tracks 
    WHERE staged_playlist_id = ? AND track_id = ?
  `).run(playlistId, cleanId);

  // Compact positions
  const remaining = db.prepare(`
    SELECT id FROM staged_playlist_tracks 
    WHERE staged_playlist_id = ? 
    ORDER BY position ASC
  `).all(playlistId) as Array<{ id: number }>;

  const updatePos = db.prepare('UPDATE staged_playlist_tracks SET position = ? WHERE id = ?');
  const compactBatch = db.transaction((rows: Array<{ id: number }>) => {
    let p = 1;
    for (const r of rows) {
      updatePos.run(p++, r.id);
    }
  });
  compactBatch(remaining);

  return getActiveStagedPlaylist();
}

export function clearStagedPlaylist(playlistId: number) {
  db.prepare('DELETE FROM staged_playlist_tracks WHERE staged_playlist_id = ?').run(playlistId);
  return getActiveStagedPlaylist();
}

export function reorderStagedPlaylistTracks(playlistId: number, orderedTrackIds: string[]) {
  const updatePos = db.prepare(`
    UPDATE staged_playlist_tracks 
    SET position = ? 
    WHERE staged_playlist_id = ? AND track_id = ?
  `);

  const reorderBatch = db.transaction((ids: string[]) => {
    let p = 1;
    for (const tid of ids) {
      const cleanId = tid.replace('spotify:track:', '');
      updatePos.run(p++, playlistId, cleanId);
    }
  });

  reorderBatch(orderedTrackIds);
  return getActiveStagedPlaylist();
}

export function deleteStagedPlaylist(playlistId: number) {
  db.prepare('DELETE FROM staged_playlists WHERE id = ?').run(playlistId);
  return getActiveStagedPlaylist();
}

export default db;