import axios from 'axios';
import db from './db';

export async function fetchUserTracks() {
  const tokenRecord = db.prepare('SELECT value FROM settings WHERE key = ?').get('spotify_access_token') as { value: string } | undefined;
  const token = tokenRecord?.value;
  if (!token) return { error: 'No token' };

  try {
    const response = await axios.get('https://api.spotify.com/v1/me/tracks?limit=50', {
      headers: { Authorization: `Bearer ${token}` }
    });

    const tracksToSaveList = response.data.items.map((item: any) => ({
      id: item.track.id,
      name: item.track.name,
      artist: item.track.artists[0]?.name || 'Unknown Artist',
      artist_id: item.track.artists[0]?.id || '',
      album: item.track.album.name,
      release_year: item.track.album.release_date?.substring(0, 4) || '',
      uri: item.track.uri,
      image_url: item.track.album.images[0]?.url,
      bpm: 0,
      energy: 0,
      danceability: 0,
      valence: 0,
      acousticness: 0
    })).filter((t: any) => t.id);

    // Fetch audio features in batches of 100
    const trackIds = tracksToSaveList.map((t: any) => t.id);
    for (let i = 0; i < trackIds.length; i += 100) {
      const batchIds = trackIds.slice(i, i + 100).join(',');
      try {
        const featuresResponse = await axios.get(`https://api.spotify.com/v1/audio-features?ids=${batchIds}`, {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        const features = featuresResponse.data.audio_features;
        
        if (features) {
          features.forEach((feature: any) => {
            if (feature) {
              const track = tracksToSaveList.find((t: any) => t.id === feature.id);
              if (track) {
                track.bpm = feature.tempo || 0;
                track.energy = feature.energy || 0;
                track.danceability = feature.danceability || 0;
                track.valence = feature.valence || 0;
                track.acousticness = feature.acousticness || 0;
              }
            }
          });
        }
      } catch (featureError) {
        console.error('Failed to fetch audio features, saving default values');
      }
    }

    const insertMany = db.transaction((tracksArray: any[]) => {
      const stmt = db.prepare(`
        INSERT OR REPLACE INTO tracks 
        (id, name, artist, artist_id, album, release_year, uri, image_url, bpm, energy, danceability, valence, acousticness) 
        VALUES (@id, @name, @artist, @artist_id, @album, @release_year, @uri, @image_url, @bpm, @energy, @danceability, @valence, @acousticness)
      `);
      for (const track of tracksArray) {
        stmt.run(track);
      }
    });

    insertMany(tracksToSaveList);
    return { success: true, count: tracksToSaveList.length };
  } catch (error: any) {
    console.error('Fetch Tracks Error:', error.response?.data || error.message);
    return { success: false, error: error.message };
  }
}

export async function searchSpotify(query: string) {
  const tokenRecord = db.prepare('SELECT value FROM settings WHERE key = ?').get('spotify_access_token') as { value: string } | undefined;
  const token = tokenRecord?.value;
  if (!token) return { error: 'No token' };

  try {
    const response = await axios.get(`https://api.spotify.com/v1/search?q=${encodeURIComponent(query)}&type=track&limit=20`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    const tracks = response.data.tracks.items.map((track: any) => ({
      id: track.id,
      name: track.name,
      artist: track.artists[0]?.name || 'Unknown Artist',
      album: track.album.name,
      uri: track.uri,
      image_url: track.album.images[0]?.url,
    }));

    return { success: true, data: tracks };
  } catch (error: any) {
    console.error('Search Spotify Error:', error.response?.data || error.message);
    return { success: false, error: error.message };
  }
}
