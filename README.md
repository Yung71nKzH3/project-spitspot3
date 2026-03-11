# SpitSpot Pro 🎵

The ultimate Desktop application for music lovers. Log, rate, and review your music discoveries, and build powerful playlists using SQL.

## 🚀 Features
- **Music Journal**: A "Letterboxd for Music" experience.
- **Power Playlist Builder**: Use raw SQL to query your Spotify library and generate complex playlists.
- **Premium Dark Mode**: A sleek, pro-tool aesthetic inspired by modern studio software.
- **Local SQLite Integration**: Fast, offline-capable storage for all your music data.

## 🛠 Setup
1. **Spotify API**:
   - Go to the [Spotify Developer Dashboard](https://developer.spotify.com/dashboard).
   - Create an app and get your **Client ID**.
   - Add `http://localhost:7777/callback` as a Redirect URI.
2. **Environment**:
   - Create a `.env` file in the root or update `electron/main/auth.ts` with your Client ID.
3. **Run**:
   ```bash
   npm install
   npm run dev
   ```

## 🏗 Tech Stack
- **Electron** + **Vite** + **React**
- **better-sqlite3** for local data
- **Tailwind CSS** for styling
- **Lucide React** for iconography
