import 'dotenv/config'
import { app, BrowserWindow, shell, ipcMain } from 'electron'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import os from 'node:os'
import { update } from './update'
import { 
  initDb, 
  getArtistsSummary, 
  getArtistReleases, 
  getTrackWithReview, 
  saveTrackReview,
  getActiveStagedPlaylist,
  getAllStagedPlaylists,
  createStagedPlaylist,
  setActiveStagedPlaylist,
  addTracksToStagedPlaylist,
  removeTrackFromStagedPlaylist,
  clearStagedPlaylist,
  reorderStagedPlaylistTracks,
  updateStagedPlaylistDetails,
  getTopRatedTracks,
  getAlbumTracks,
  toggleTrackedArtist,
  getTrackedArtists
} from './db'
import db from './db'
import { setupAuthHandlers } from './auth'
import { 
  fetchFullUserLibrary, 
  createSpotifyPlaylist, 
  fetchSingleTrackAudioFeatures,
  publishStagedPlaylistToSpotify,
  loadSpotifyPlaylistIntoWorkbench,
  fetchArtistCompleteDiscography,
  scanMultipleArtists
} from './spotify_service'

const require = createRequire(import.meta.url)
const __dirname = path.dirname(fileURLToPath(import.meta.url))

// The built directory structure
//
// ├─┬ dist-electron
// │ ├─┬ main
// │ │ └── index.js    > Electron-Main
// │ └─┬ preload
// │   └── index.mjs   > Preload-Scripts
// ├─┬ dist
// │ └── index.html    > Electron-Renderer
//
process.env.APP_ROOT = path.join(__dirname, '../..')

export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')
export const VITE_DEV_SERVER_URL = process.env.VITE_DEV_SERVER_URL

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, 'public')
  : RENDERER_DIST

// Disable GPU Acceleration for Windows 7
if (os.release().startsWith('6.1')) app.disableHardwareAcceleration()

// Set application name for Windows 10+ notifications
if (process.platform === 'win32') app.setAppUserModelId(app.getName())

if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

let win: BrowserWindow | null = null
const preload = path.join(__dirname, '../preload/index.mjs')
const indexHtml = path.join(RENDERER_DIST, 'index.html')

async function createWindow() {
  win = new BrowserWindow({
    title: 'SpitSpot Pro',
    icon: path.join(process.env.VITE_PUBLIC, 'favicon.ico'),
    width: 1280,
    height: 850,
    minWidth: 1024,
    minHeight: 700,
    backgroundColor: '#000000',
    webPreferences: {
      preload,
    },
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
    // Only open devTool if explicitly requested via environment variable
    if (process.env.OPEN_DEVTOOLS === 'true') {
      win.webContents.openDevTools()
    }
  } else {
    win.loadFile(indexHtml)
  }

  // Test actively push message to the Electron-Renderer
  win.webContents.on('did-finish-load', () => {
    win?.webContents.send('main-process-message', new Date().toLocaleString())
  })

  // Make all links open with the browser, not with the application
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) shell.openExternal(url)
    return { action: 'deny' }
  })

  // Auto update
  update(win)

  setupAuthHandlers(win)
}

app.whenReady().then(() => {
  initDb()
  createWindow()
})

app.on('window-all-closed', () => {
  win = null
  if (process.platform !== 'darwin') app.quit()
})

app.on('second-instance', () => {
  if (win) {
    // Focus on the main window if the user tried to open another
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

app.on('activate', () => {
  const allWindows = BrowserWindow.getAllWindows()
  if (allWindows.length) {
    allWindows[0].focus()
  } else {
    createWindow()
  }
})

ipcMain.handle('get-tracks', () => {
  return db.prepare('SELECT * FROM tracks ORDER BY added_at DESC').all();
});

ipcMain.handle('get-artists-summary', () => {
  return getArtistsSummary();
});

ipcMain.handle('get-artist-releases', (_, artistName: string) => {
  return getArtistReleases(artistName);
});

ipcMain.handle('get-track-detail', (_, trackId: string) => {
  return getTrackWithReview(trackId);
});

ipcMain.handle('fetch-single-audio-features', async (_, trackId: string) => {
  const result = await fetchSingleTrackAudioFeatures(trackId);
  if (result.success) {
    return getTrackWithReview(trackId);
  }
  return null;
});

ipcMain.handle('save-track-review', (_, { trackId, rating, comment }) => {
  return saveTrackReview(trackId, rating, comment);
});

ipcMain.handle('get-top-rated-tracks', (_, { limit, artistName } = {}) => {
  return getTopRatedTracks(limit || 50, artistName);
});

ipcMain.handle('get-album-tracks', (_, { artistName, albumName }) => {
  return getAlbumTracks(artistName, albumName);
});

ipcMain.handle('fetch-artist-discography', async (_, artistName: string) => {
  return await fetchArtistCompleteDiscography(artistName);
});

ipcMain.handle('toggle-tracked-artist', (_, { artistName, spotifyId, imageUrl }) => {
  return toggleTrackedArtist(artistName, spotifyId, imageUrl);
});

ipcMain.handle('get-tracked-artists', () => {
  return getTrackedArtists();
});

ipcMain.handle('scan-multiple-artists', async (_, artistNames: string[]) => {
  return await scanMultipleArtists(artistNames);
});

// Staged Playlist Workbench IPCs
ipcMain.handle('get-active-staged-playlist', () => {
  return getActiveStagedPlaylist();
});

ipcMain.handle('get-all-staged-playlists', () => {
  return getAllStagedPlaylists();
});

ipcMain.handle('create-staged-playlist', (_, { name, description, spotifyId }) => {
  return createStagedPlaylist(name, description, spotifyId);
});

ipcMain.handle('set-active-staged-playlist', (_, id: number) => {
  return setActiveStagedPlaylist(id);
});

ipcMain.handle('add-to-staged-playlist', (_, { playlistId, trackIds, allowDuplicates }) => {
  return addTracksToStagedPlaylist(playlistId, trackIds, allowDuplicates);
});

ipcMain.handle('remove-from-staged-playlist', (_, { playlistId, trackId }) => {
  return removeTrackFromStagedPlaylist(playlistId, trackId);
});

ipcMain.handle('clear-staged-playlist', (_, playlistId: number) => {
  return clearStagedPlaylist(playlistId);
});

ipcMain.handle('reorder-staged-playlist', (_, { playlistId, orderedTrackIds }) => {
  return reorderStagedPlaylistTracks(playlistId, orderedTrackIds);
});

ipcMain.handle('update-staged-playlist-details', (_, { id, name, description }) => {
  return updateStagedPlaylistDetails(id, name, description);
});

ipcMain.handle('publish-staged-playlist', async (_, { playlistId, options }) => {
  return await publishStagedPlaylistToSpotify(playlistId, options || {});
});

ipcMain.handle('load-spotify-playlist-into-workbench', async (_, spotifyPlaylistId: string) => {
  return await loadSpotifyPlaylistIntoWorkbench(spotifyPlaylistId);
});

ipcMain.handle('get-playlists', () => {
  return db.prepare('SELECT * FROM playlists ORDER BY name ASC').all();
});

ipcMain.handle('get-recipes', () => {
  return db.prepare('SELECT * FROM saved_recipes ORDER BY is_preset DESC, id ASC').all();
});

ipcMain.handle('save-recipe', (_, { name, description, query }) => {
  const stmt = db.prepare('INSERT INTO saved_recipes (name, description, query, is_preset) VALUES (?, ?, ?, 0)');
  const info = stmt.run(name, description || '', query);
  return { success: true, id: info.lastInsertRowid };
});

ipcMain.handle('delete-recipe', (_, id) => {
  const stmt = db.prepare('DELETE FROM saved_recipes WHERE id = ? AND is_preset = 0');
  stmt.run(id);
  return { success: true };
});

ipcMain.handle('run-query', (_, rawQuery: string) => {
  const startTime = Date.now();
  try {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      return { success: false, error: 'Query is empty' };
    }

    // Only allow SELECT statements for safety in query builder
    const isSelect = /^SELECT\b/i.test(trimmed) || /^WITH\b/i.test(trimmed);
    if (!isSelect) {
      return { success: false, error: 'Only SELECT statements are allowed in the Query Builder' };
    }

    const stmt = db.prepare(trimmed);
    const data = stmt.all();
    const executionTimeMs = Date.now() - startTime;

    let columns: string[] = [];
    if (data.length > 0 && typeof data[0] === 'object' && data[0] !== null) {
      columns = Object.keys(data[0]);
    } else {
      // Try to get column names from statement columns
      try {
        columns = stmt.columns().map(c => c.name);
      } catch {
        columns = [];
      }
    }

    return {
      success: true,
      data,
      columns,
      rowCount: data.length,
      executionTimeMs,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message || 'SQL execution failed',
      executionTimeMs: Date.now() - startTime,
    };
  }
});

ipcMain.handle('create-playlist', async (_, options) => {
  return await createSpotifyPlaylist(options);
});

ipcMain.handle('add-review', (_, { trackId, rating, comment }) => {
  const stmt = db.prepare('INSERT INTO reviews (track_id, rating, comment) VALUES (?, ?, ?)');
  return stmt.run(trackId, rating, comment);
});

ipcMain.handle('sync-library', async () => {
  return await fetchFullUserLibrary();
});

// New window example arg: new windows url
ipcMain.handle('open-win', (_, arg) => {
  const childWindow = new BrowserWindow({
    webPreferences: {
      preload,
      nodeIntegration: true,
      contextIsolation: false,
    },
  })

  if (VITE_DEV_SERVER_URL) {
    childWindow.loadURL(`${VITE_DEV_SERVER_URL}#${arg}`)
  } else {
    childWindow.loadFile(indexHtml, { hash: arg })
  }
})
