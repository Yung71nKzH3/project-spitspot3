import axios from 'axios';
import { BrowserWindow } from 'electron';
import db from './db';
import { getValidAccessToken } from './auth';

interface SyncProgress {
  stage: 'tracks' | 'audio-features' | 'playlists' | 'done';
  message: string;
  current: number;
  total: number;
  percent: number;
}

function broadcastProgress(progress: SyncProgress) {
  const windows = BrowserWindow.getAllWindows();
  for (const win of windows) {
    if (!win.isDestroyed()) {
      win.webContents.send('sync-progress', progress);
    }
  }
}

export async function fetchFullUserLibrary(): Promise<{ success: boolean; trackCount: number; error?: string }> {
  const token = await getValidAccessToken();
  if (!token) return { success: false, trackCount: 0, error: 'Not authenticated with Spotify' };

  try {
    let offset = 0;
    const limit = 50;
    let total = 0;
    let totalFetched = 0;
    const allTrackIds: string[] = [];

    const insertTrackStmt = db.prepare(`
      INSERT OR REPLACE INTO tracks (
        id, name, artist, artists_json, album, album_id, album_type, track_number, disc_number,
        release_date, release_year, duration_ms, popularity, explicit, uri, image_url, added_at
      ) VALUES (
        @id, @name, @artist, @artists_json, @album, @album_id, @album_type, @track_number, @disc_number,
        @release_date, @release_year, @duration_ms, @popularity, @explicit, @uri, @image_url, @added_at
      )
    `);

    // 1. Paginated Track Ingestion
    broadcastProgress({
      stage: 'tracks',
      message: 'Connecting to Spotify library...',
      current: 0,
      total: 0,
      percent: 0,
    });

    let hasMore = true;
    while (hasMore) {
      const response = await axios.get(`https://api.spotify.com/v1/me/tracks?limit=${limit}&offset=${offset}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const data = response.data;
      total = data.total || 0;
      const items = data.items || [];

      if (items.length === 0) {
        hasMore = false;
        break;
      }

      const tracksToInsert = items.map((item: any) => {
        const t = item.track;
        const releaseDate = t.album?.release_date || '';
        let releaseYear: number | null = null;
        if (releaseDate && releaseDate.length >= 4) {
          const parsed = parseInt(releaseDate.slice(0, 4), 10);
          if (!isNaN(parsed)) releaseYear = parsed;
        }

        return {
          id: t.id,
          name: t.name,
          artist: t.artists?.[0]?.name || 'Unknown Artist',
          artists_json: JSON.stringify(t.artists?.map((a: any) => ({ id: a.id, name: a.name })) || []),
          album: t.album?.name || 'Unknown Album',
          album_id: t.album?.id || null,
          album_type: t.album?.album_type || 'album',
          track_number: t.track_number || 1,
          disc_number: t.disc_number || 1,
          release_date: releaseDate,
          release_year: releaseYear,
          duration_ms: t.duration_ms || 0,
          popularity: t.popularity ?? 0,
          explicit: t.explicit ? 1 : 0,
          uri: t.uri,
          image_url: t.album?.images?.[0]?.url || null,
          added_at: item.added_at,
        };
      });

      const insertBatch = db.transaction((rows: typeof tracksToInsert) => {
        for (const row of rows) {
          insertTrackStmt.run(row);
          allTrackIds.push(row.id);
        }
      });

      insertBatch(tracksToInsert);
      totalFetched += tracksToInsert.length;

      broadcastProgress({
        stage: 'tracks',
        message: `Syncing tracks (${totalFetched} of ${total})...`,
        current: totalFetched,
        total,
        percent: total > 0 ? Math.round((totalFetched / total) * 100) : 100,
      });

      if (data.next) {
        offset += limit;
      } else {
        hasMore = false;
      }
    }

    // 2. Audio Features Enrichment
    await enrichAudioFeatures(token, allTrackIds);

    // 3. User Playlists Ingestion
    await fetchUserPlaylists(token);

    broadcastProgress({
      stage: 'done',
      message: `Sync complete! Synced ${totalFetched} tracks.`,
      current: totalFetched,
      total: totalFetched,
      percent: 100,
    });

    return { success: true, trackCount: totalFetched };
  } catch (error: any) {
    console.error('Full Library Sync Error:', error.response?.data || error.message);
    return { success: false, trackCount: 0, error: error.response?.data?.error?.message || error.message };
  }
}

async function enrichAudioFeatures(token: string, trackIds: string[]) {
  // If specific IDs not passed, query tracks that lack audio features
  let idsToFetch = trackIds;
  if (!idsToFetch || idsToFetch.length === 0) {
    const rows = db.prepare('SELECT id FROM tracks WHERE tempo IS NULL').all() as Array<{ id: string }>;
    idsToFetch = rows.map((r) => r.id);
  }

  if (idsToFetch.length === 0) return;

  const updateStmt = db.prepare(`
    UPDATE tracks SET
      tempo = @tempo,
      danceability = @danceability,
      energy = @energy,
      valence = @valence,
      acousticness = @acousticness,
      instrumentalness = @instrumentalness,
      liveness = @liveness,
      speechiness = @speechiness,
      loudness = @loudness,
      key = @key,
      mode = @mode,
      time_signature = @time_signature
    WHERE id = @id
  `);

  const chunkSize = 100;
  let processed = 0;
  const total = idsToFetch.length;

  for (let i = 0; i < idsToFetch.length; i += chunkSize) {
    const chunk = idsToFetch.slice(i, i + chunkSize);
    try {
      const res = await axios.get(`https://api.spotify.com/v1/audio-features?ids=${chunk.join(',')}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const audioFeaturesList = res.data?.audio_features || [];
      const updateBatch = db.transaction((features: any[]) => {
        for (const feat of features) {
          if (!feat || !feat.id) continue;
          updateStmt.run({
            id: feat.id,
            tempo: feat.tempo ?? null,
            danceability: feat.danceability ?? null,
            energy: feat.energy ?? null,
            valence: feat.valence ?? null,
            acousticness: feat.acousticness ?? null,
            instrumentalness: feat.instrumentalness ?? null,
            liveness: feat.liveness ?? null,
            speechiness: feat.speechiness ?? null,
            loudness: feat.loudness ?? null,
            key: feat.key ?? null,
            mode: feat.mode ?? null,
            time_signature: feat.time_signature ?? null,
          });
        }
      });

      updateBatch(audioFeaturesList);
    } catch (err: any) {
      console.warn('Audio features chunk failed (may be unsupported or rate-limited):', err.message);
      // Don't break the entire sync if audio-features API has limitations
      break;
    }

    processed += chunk.length;
    broadcastProgress({
      stage: 'audio-features',
      message: `Analyzing audio features (${processed} of ${total})...`,
      current: processed,
      total,
      percent: Math.round((processed / total) * 100),
    });
  }
}

export async function fetchUserPlaylists(token: string) {
  try {
    let offset = 0;
    const limit = 50;
    let hasMore = true;

    const insertPlaylistStmt = db.prepare(`
      INSERT OR REPLACE INTO playlists (
        id, name, description, owner_name, tracks_count, is_public, is_collaborative, snapshot_id, image_url, uri
      ) VALUES (
        @id, @name, @description, @owner_name, @tracks_count, @is_public, @is_collaborative, @snapshot_id, @image_url, @uri
      )
    `);

    while (hasMore) {
      const res = await axios.get(`https://api.spotify.com/v1/me/playlists?limit=${limit}&offset=${offset}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const items = res.data?.items || [];
      if (items.length === 0) break;

      const playlistsToInsert = items.map((p: any) => ({
        id: p.id,
        name: p.name,
        description: p.description || '',
        owner_name: p.owner?.display_name || p.owner?.id || 'Unknown',
        tracks_count: p.tracks?.total || 0,
        is_public: p.public ? 1 : 0,
        is_collaborative: p.collaborative ? 1 : 0,
        snapshot_id: p.snapshot_id,
        image_url: p.images?.[0]?.url || null,
        uri: p.uri,
      }));

      const insertBatch = db.transaction((rows: typeof playlistsToInsert) => {
        for (const row of rows) {
          insertPlaylistStmt.run(row);
        }
      });
      insertBatch(playlistsToInsert);

      if (res.data.next) {
        offset += limit;
      } else {
        hasMore = false;
      }
    }
  } catch (err: any) {
    console.warn('Playlists sync warning:', err.response?.data || err.message);
  }
}

export async function createSpotifyPlaylist(options: {
  name: string;
  description?: string;
  isPublic?: boolean;
  trackUris: string[];
}): Promise<{ success: boolean; playlistId?: string; playlistUrl?: string; tracksAdded?: number; error?: string }> {
  const token = await getValidAccessToken();
  if (!token) return { success: false, error: 'Not authenticated with Spotify' };

  try {
    // 1. Get current user ID
    const meRes = await axios.get('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    const userId = meRes.data.id;

    // 2. Create the Playlist
    const createRes = await axios.post(
      `https://api.spotify.com/v1/users/${userId}/playlists`,
      {
        name: options.name || 'SpitSpot Master Playlist',
        description: options.description || 'Generated with SpitSpot Pro SQL Studio',
        public: options.isPublic ?? false,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const playlist = createRes.data;
    const playlistId = playlist.id;
    const playlistUrl = playlist.external_urls?.spotify;

    // Filter valid Spotify track URIs (spotify:track:...)
    const validUris = options.trackUris.filter((uri) => uri && uri.startsWith('spotify:track:'));

    // 3. Add tracks in batches of 100
    const chunkSize = 100;
    for (let i = 0; i < validUris.length; i += chunkSize) {
      const chunk = validUris.slice(i, i + chunkSize);
      await axios.post(
        `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
        { uris: chunk },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    return {
      success: true,
      playlistId,
      playlistUrl,
      tracksAdded: validUris.length,
    };
  } catch (error: any) {
    console.error('Create Spotify Playlist Error:', error.response?.data || error.message);
    return {
      success: false,
      error: error.response?.data?.error?.message || error.message,
    };
  }
}

export async function fetchSingleTrackAudioFeatures(trackId: string) {
  const token = await getValidAccessToken();
  if (!token) return { success: false, error: 'Not authenticated with Spotify' };

  try {
    const res = await axios.get(`https://api.spotify.com/v1/audio-features/${trackId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const feat = res.data;
    if (feat && feat.id) {
      db.prepare(`
        UPDATE tracks SET
          tempo = @tempo,
          danceability = @danceability,
          energy = @energy,
          valence = @valence,
          acousticness = @acousticness,
          instrumentalness = @instrumentalness,
          liveness = @liveness,
          speechiness = @speechiness,
          loudness = @loudness,
          key = @key,
          mode = @mode,
          time_signature = @time_signature
        WHERE id = @id
      `).run({
        id: feat.id,
        tempo: feat.tempo ?? null,
        danceability: feat.danceability ?? null,
        energy: feat.energy ?? null,
        valence: feat.valence ?? null,
        acousticness: feat.acousticness ?? null,
        instrumentalness: feat.instrumentalness ?? null,
        liveness: feat.liveness ?? null,
        speechiness: feat.speechiness ?? null,
        loudness: feat.loudness ?? null,
        key: feat.key ?? null,
        mode: feat.mode ?? null,
        time_signature: feat.time_signature ?? null,
      });

      return { success: true, audioFeatures: feat };
    }
    return { success: false, error: 'Audio features not found for this track' };
  } catch (err: any) {
    console.warn('Single audio features error:', err.response?.data || err.message);
    return { success: false, error: err.response?.data?.error?.message || err.message };
  }
}

export async function publishStagedPlaylistToSpotify(stagedPlaylistId: number, options: { isPublic?: boolean; newPlaylistName?: string }) {
  const token = await getValidAccessToken();
  if (!token) return { success: false, error: 'Not authenticated with Spotify' };

  const staged = db.prepare('SELECT * FROM staged_playlists WHERE id = ?').get(stagedPlaylistId) as any;
  if (!staged) return { success: false, error: 'Staged playlist not found' };

  const stagedTracks = db.prepare(`
    SELECT t.uri, t.id
    FROM staged_playlist_tracks spt
    JOIN tracks t ON spt.track_id = t.id
    WHERE spt.staged_playlist_id = ?
    ORDER BY spt.position ASC
  `).all(stagedPlaylistId) as Array<{ uri: string; id: string }>;

  const validUris = stagedTracks
    .map(t => t.uri || (t.id ? `spotify:track:${t.id}` : null))
    .filter((u): u is string => Boolean(u && u.startsWith('spotify:track:')));

  if (validUris.length === 0) {
    return { success: false, error: 'No tracks staged in workbench to publish' };
  }

  try {
    let playlistId = staged.spotify_id;
    let playlistUrl = `https://open.spotify.com/playlist/${playlistId}`;
    let isNew = false;

    // If no existing Spotify playlist, or user asked to create as new
    if (!playlistId || options.newPlaylistName) {
      const meRes = await axios.get('https://api.spotify.com/v1/me', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const userId = meRes.data.id;

      const createRes = await axios.post(
        `https://api.spotify.com/v1/users/${userId}/playlists`,
        {
          name: options.newPlaylistName || staged.name || 'SpitSpot Master Playlist',
          description: staged.description || 'Crafted with SpitSpot Pro Workbench',
          public: options.isPublic ?? false,
        },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );
      playlistId = createRes.data.id;
      playlistUrl = createRes.data.external_urls?.spotify;
      isNew = true;

      // Update staged playlist record with new spotify_id
      db.prepare('UPDATE staged_playlists SET spotify_id = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').run(playlistId, stagedPlaylistId);
    }

    // Set/Update tracks in chunks of 100
    // If updating existing playlist, replace first chunk with PUT, then append remaining with POST
    const chunkSize = 100;
    const firstChunk = validUris.slice(0, chunkSize);

    await axios.put(
      `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
      { uris: firstChunk },
      {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      }
    );

    // Append subsequent chunks if more than 100 tracks
    for (let i = chunkSize; i < validUris.length; i += chunkSize) {
      const chunk = validUris.slice(i, i + chunkSize);
      await axios.post(
        `https://api.spotify.com/v1/playlists/${playlistId}/tracks`,
        { uris: chunk },
        {
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      );
    }

    return {
      success: true,
      playlistId,
      playlistUrl,
      isNew,
      tracksCount: validUris.length,
    };
  } catch (error: any) {
    console.error('Publish Playlist Error:', error.response?.data || error.message);
    return {
      success: false,
      error: error.response?.data?.error?.message || error.message,
    };
  }
}

export async function loadSpotifyPlaylistIntoWorkbench(spotifyPlaylistId: string) {
  const token = await getValidAccessToken();
  if (!token) return { success: false, error: 'Not authenticated with Spotify' };

  try {
    const playlistRes = await axios.get(`https://api.spotify.com/v1/playlists/${spotifyPlaylistId}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const pData = playlistRes.data;

    let offset = 0;
    const limit = 100;
    let hasMore = true;
    const fetchedTracks: any[] = [];

    const insertTrackStmt = db.prepare(`
      INSERT OR REPLACE INTO tracks (
        id, name, artist, artists_json, album, album_id, album_type, track_number, disc_number,
        release_date, release_year, duration_ms, popularity, explicit, uri, image_url, added_at
      ) VALUES (
        @id, @name, @artist, @artists_json, @album, @album_id, @album_type, @track_number, @disc_number,
        @release_date, @release_year, @duration_ms, @popularity, @explicit, @uri, @image_url, @added_at
      )
    `);

    while (hasMore) {
      const tracksRes = await axios.get(
        `https://api.spotify.com/v1/playlists/${spotifyPlaylistId}/tracks?limit=${limit}&offset=${offset}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const items = tracksRes.data?.items || [];
      if (items.length === 0) break;

      for (const item of items) {
        const t = item.track;
        if (!t || !t.id) continue;

        const releaseDate = t.album?.release_date || '';
        let releaseYear: number | null = null;
        if (releaseDate && releaseDate.length >= 4) {
          const parsed = parseInt(releaseDate.slice(0, 4), 10);
          if (!isNaN(parsed)) releaseYear = parsed;
        }

        const trackRow = {
          id: t.id,
          name: t.name,
          artist: t.artists?.[0]?.name || 'Unknown Artist',
          artists_json: JSON.stringify(t.artists?.map((a: any) => ({ id: a.id, name: a.name })) || []),
          album: t.album?.name || 'Unknown Album',
          album_id: t.album?.id || null,
          album_type: t.album?.album_type || 'album',
          track_number: t.track_number || 1,
          disc_number: t.disc_number || 1,
          release_date: releaseDate,
          release_year: releaseYear,
          duration_ms: t.duration_ms || 0,
          popularity: t.popularity ?? 0,
          explicit: t.explicit ? 1 : 0,
          uri: t.uri,
          image_url: t.album?.images?.[0]?.url || null,
          added_at: item.added_at || new Date().toISOString(),
        };

        insertTrackStmt.run(trackRow);
        fetchedTracks.push(trackRow);
      }

      if (tracksRes.data?.next) {
        offset += limit;
      } else {
        hasMore = false;
      }
    }

    const createRes = db.prepare(`
      INSERT INTO staged_playlists (name, description, spotify_id)
      VALUES (?, ?, ?)
    `).run(pData.name, pData.description || 'Imported from Spotify for Workbench editing', spotifyPlaylistId);

    const stagedId = createRes.lastInsertRowid;
    const { setSetting } = await import('./db');
    setSetting('active_staged_playlist_id', stagedId.toString());

    const insertStagedTrack = db.prepare(`
      INSERT INTO staged_playlist_tracks (staged_playlist_id, track_id, position)
      VALUES (?, ?, ?)
    `);

    let pos = 1;
    const addBatch = db.transaction((tracksList: any[]) => {
      for (const t of tracksList) {
        insertStagedTrack.run(stagedId, t.id, pos++);
      }
    });
    addBatch(fetchedTracks);

    const { getActiveStagedPlaylist } = await import('./db');
    return { success: true, ...getActiveStagedPlaylist() };
  } catch (err: any) {
    console.error('Load Spotify Playlist Error:', err.response?.data || err.message);
    return { success: false, error: err.response?.data?.error?.message || err.message };
  }
}

export async function fetchArtistCompleteDiscography(artistName: string): Promise<{
  success: boolean;
  albumsCount: number;
  tracksAdded: number;
  totalTracks: number;
  error?: string;
}> {
  const token = await getValidAccessToken();
  if (!token) return { success: false, albumsCount: 0, tracksAdded: 0, totalTracks: 0, error: 'Not authenticated with Spotify' };

  try {
    broadcastProgress({
      stage: 'tracks',
      message: `Searching Spotify catalog for "${artistName}"...`,
      current: 0,
      total: 100,
      percent: 5,
    });

    // 1. Locate Spotify Artist ID
    let spotifyArtistId: string | null = null;
    const row = db.prepare('SELECT artists_json FROM tracks WHERE artist = ? AND artists_json IS NOT NULL LIMIT 1').get(artistName) as { artists_json: string } | undefined;
    if (row && row.artists_json) {
      try {
        const parsed = JSON.parse(row.artists_json);
        if (Array.isArray(parsed) && parsed[0]?.id) {
          spotifyArtistId = parsed[0].id;
        }
      } catch {}
    }

    if (!spotifyArtistId) {
      const searchRes = await axios.get(`https://api.spotify.com/v1/search?q=${encodeURIComponent(artistName)}&type=artist&limit=1`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const found = searchRes.data?.artists?.items?.[0];
      if (found?.id) {
        spotifyArtistId = found.id;
      }
    }

    if (!spotifyArtistId) {
      return { success: false, albumsCount: 0, tracksAdded: 0, totalTracks: 0, error: `Artist "${artistName}" was not found on Spotify.` };
    }

    // 2. Fetch all albums & singles for this artist
    broadcastProgress({
      stage: 'tracks',
      message: `Fetching discography albums and singles for "${artistName}"...`,
      current: 10,
      total: 100,
      percent: 15,
    });

    const albums: any[] = [];
    const seenAlbumNames = new Set<string>();
    let nextUrl: string | null = `https://api.spotify.com/v1/artists/${spotifyArtistId}/albums?include_groups=album,single&limit=50`;

    while (nextUrl && albums.length < 150) {
      const albRes: any = await axios.get(nextUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const items = albRes.data.items || [];
      for (const item of items) {
        const normName = item.name.toLowerCase().trim();
        // Skip obvious identical duplicates
        if (!seenAlbumNames.has(`${normName}_${item.album_type}`)) {
          seenAlbumNames.add(`${normName}_${item.album_type}`);
          albums.push(item);
        }
      }
      nextUrl = albRes.data.next;
    }

    // Count existing tracks for this artist before scan
    const beforeCountRow = db.prepare('SELECT COUNT(*) as count FROM tracks WHERE artist = ?').get(artistName) as { count: number };
    const beforeCount = beforeCountRow?.count || 0;

    const insertTrackStmt = db.prepare(`
      INSERT INTO tracks (
        id, name, artist, artists_json, album, album_id, album_type, track_number, disc_number,
        release_date, release_year, duration_ms, popularity, explicit, uri, image_url, added_at
      ) VALUES (
        @id, @name, @artist, @artists_json, @album, @album_id, @album_type, @track_number, @disc_number,
        @release_date, @release_year, @duration_ms, @popularity, @explicit, @uri, @image_url, @added_at
      )
      ON CONFLICT(id) DO UPDATE SET
        album = excluded.album,
        album_id = excluded.album_id,
        album_type = excluded.album_type,
        track_number = excluded.track_number,
        disc_number = excluded.disc_number,
        release_date = excluded.release_date,
        release_year = excluded.release_year,
        image_url = COALESCE(tracks.image_url, excluded.image_url),
        popularity = CASE WHEN excluded.popularity > 0 THEN excluded.popularity ELSE tracks.popularity END
    `);

    // 3. For each album, fetch its tracklist (SMART SKIP: Skip albums already in SQLite)
    let processedAlbums = 0;
    const allFetchedTracks: any[] = [];
    let skippedAlbumsCount = 0;

    for (const album of albums) {
      processedAlbums++;

      // Check which tracks we already have for this album in SQLite
      const existingTracksInDb = db
        .prepare('SELECT id FROM tracks WHERE album_id = ? OR (artist = ? AND album = ?)')
        .all(album.id, artistName, album.name) as Array<{ id: string }>;
      const existingTrackIds = new Set(existingTracksInDb.map((r) => r.id));

      // If we already have the complete album locally, skip API call!
      if (album.total_tracks && existingTrackIds.size >= album.total_tracks) {
        skippedAlbumsCount++;
        continue;
      }

      broadcastProgress({
        stage: 'tracks',
        message: `Scanning album ${processedAlbums} of ${albums.length}: "${album.name}"...`,
        current: processedAlbums,
        total: albums.length,
        percent: Math.round(15 + (processedAlbums / albums.length) * 70),
      });

      try {
        const tracksRes = await axios.get(`https://api.spotify.com/v1/albums/${album.id}/tracks?limit=50`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const items = tracksRes.data?.items || [];
        const releaseDate = album.release_date || '';
        let releaseYear: number | null = null;
        if (releaseDate && releaseDate.length >= 4) {
          const parsed = parseInt(releaseDate.slice(0, 4), 10);
          if (!isNaN(parsed)) releaseYear = parsed;
        }

        // Only process tracks that aren't already saved
        const missingItems = items.filter((t: any) => !existingTrackIds.has(t.id));

        for (const t of missingItems) {
          if (!t || !t.id) continue;
          allFetchedTracks.push({
            id: t.id,
            name: t.name,
            artist: t.artists?.[0]?.name || artistName,
            artists_json: JSON.stringify(t.artists?.map((a: any) => ({ id: a.id, name: a.name })) || []),
            album: album.name,
            album_id: album.id,
            album_type: album.album_type || 'album',
            track_number: t.track_number || 1,
            disc_number: t.disc_number || 1,
            release_date: releaseDate,
            release_year: releaseYear,
            duration_ms: t.duration_ms || 0,
            popularity: 0,
            explicit: t.explicit ? 1 : 0,
            uri: t.uri,
            image_url: album.images?.[0]?.url || null,
            added_at: new Date().toISOString(),
          });
        }
      } catch (err) {
        console.warn(`Could not fetch tracks for album ${album.id}:`, err);
      }
    }

    // 4. Enrich track popularity in chunks of 50
    if (allFetchedTracks.length > 0) {
      const trackIdMap = new Map<string, number>();
      for (let i = 0; i < allFetchedTracks.length; i += 50) {
        const chunk = allFetchedTracks.slice(i, i + 50);
        const ids = chunk.map((t) => t.id).join(',');
        try {
          const popRes = await axios.get(`https://api.spotify.com/v1/tracks?ids=${ids}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          const spotifyTracks = popRes.data?.tracks || [];
          for (const st of spotifyTracks) {
            if (st && st.id) {
              trackIdMap.set(st.id, st.popularity ?? 0);
            }
          }
        } catch {}
      }

      for (const t of allFetchedTracks) {
        if (trackIdMap.has(t.id)) {
          t.popularity = trackIdMap.get(t.id)!;
        }
      }

      // Upsert all fetched tracks into SQLite
      const insertBatch = db.transaction((tracksList: any[]) => {
        for (const t of tracksList) {
          insertTrackStmt.run(t);
        }
      });
      insertBatch(allFetchedTracks);
    }

    const afterCountRow = db.prepare('SELECT COUNT(*) as count FROM tracks WHERE artist = ?').get(artistName) as { count: number };
    const afterCount = afterCountRow?.count || 0;
    const tracksAdded = Math.max(0, afterCount - beforeCount);

    const { updateArtistScannedAt } = await import('./db');
    updateArtistScannedAt(artistName);

    broadcastProgress({
      stage: 'done',
      message: `Complete! Added ${tracksAdded} new songs for ${artistName} (${afterCount} total in database).`,
      current: albums.length,
      total: albums.length,
      percent: 100,
    });

    return {
      success: true,
      albumsCount: albums.length,
      tracksAdded,
      totalTracks: afterCount,
    };
  } catch (err: any) {
    console.error('Fetch Discography Error:', err.response?.data || err.message);
    return {
      success: false,
      albumsCount: 0,
      tracksAdded: 0,
      totalTracks: 0,
      error: err.response?.data?.error?.message || err.message,
    };
  }
}

export async function scanMultipleArtists(artistNames: string[]): Promise<{
  success: boolean;
  totalNewTracks: number;
  results: Array<{ artist: string; tracksAdded: number; totalTracks: number }>;
}> {
  let totalNew = 0;
  const results: Array<{ artist: string; tracksAdded: number; totalTracks: number }> = [];

  for (let i = 0; i < artistNames.length; i++) {
    const artist = artistNames[i];
    broadcastProgress({
      stage: 'tracks',
      message: `Scanning artist ${i + 1} of ${artistNames.length}: "${artist}"...`,
      current: i + 1,
      total: artistNames.length,
      percent: Math.round(((i + 1) / artistNames.length) * 100),
    });

    const res = await fetchArtistCompleteDiscography(artist);
    if (res.success) {
      totalNew += res.tracksAdded;
      results.push({ artist, tracksAdded: res.tracksAdded, totalTracks: res.totalTracks });
    }
  }

  broadcastProgress({
    stage: 'done',
    message: `Batch scan complete! Added ${totalNew} new tracks across ${artistNames.length} artists.`,
    current: artistNames.length,
    total: artistNames.length,
    percent: 100,
  });

  return { success: true, totalNewTracks: totalNew, results };
}
