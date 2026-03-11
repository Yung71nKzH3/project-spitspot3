import axios from 'axios';
import db from './db';

export async function fetchUserTracks() {
  const token = db.prepare('SELECT value FROM settings WHERE key = ?').get('spotify_access_token')?.value;
  if (!token) return { error: 'No token' };

  try {
    const response = await axios.get('https://api.spotify.com/v1/me/tracks?limit=50', {
      headers: { Authorization: `Bearer ${token}` }
    });

    const tracks = response.data.items.map((item: any) => ({
      id: item.track.id,
      name: item.track.name,
      artist: item.track.artists[0].name,
      album: item.track.album.name,
      uri: item.track.uri,
      image_url: item.track.album.images[0]?.url,
    }));

    const stmt = db.prepare('INSERT OR REPLACE INTO tracks (id, name, artist, album, uri, image_url) VALUES (?, ?, ?, ?, ?, ?)');
    const insertMany = db.transaction((tracks: any[]) => {
      for (const track of tracks) {
        stmt.run(track.id, track.name, track.artist, track.album, track.uri, track.image_url);
      }
    });

    insertMany(tracks);
    return { success: true, count: tracks.length };
  } catch (error: any) {
    console.error('Fetch Tracks Error:', error.response?.data || error.message);
    return { success: false, error: error.message };
  }
}
