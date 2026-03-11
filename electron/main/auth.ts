import { BrowserWindow, ipcMain, shell } from 'electron';
import axios from 'axios';
import crypto from 'node:crypto';
import http from 'node:http';
import db from './db';

const SPOTIFY_CLIENT_ID = process.env.VITE_SPOTIFY_CLIENT_ID || 'YOUR_CLIENT_ID_HERE';
const REDIRECT_URI = process.env.VITE_SPOTIFY_REDIRECT_URI || 'http://localhost:7777/callback';

function generateCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

function generateCodeChallenge(verifier: string) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

let codeVerifier: string;

export function setupAuthHandlers(mainWindow: BrowserWindow) {
  ipcMain.handle('spotify-login', async () => {
    codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);

    const authUrl = new URL('https://accounts.spotify.com/authorize');
    authUrl.searchParams.set('client_id', SPOTIFY_CLIENT_ID);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set('scope', 'user-read-private user-read-email user-library-read playlist-modify-public playlist-modify-private');

    // Create a temporary server to listen for the callback
    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url!, `http://${req.headers.host}`);
      const code = url.searchParams.get('code');

      if (code) {
        res.end('<h1>Authentication Successful!</h1><p>You can close this window now.</p>');
        server.close();
        
        // Exchange code for token
        const success = await exchangeCodeForToken(code);
        if (success) {
          mainWindow.webContents.send('spotify-logged-in');
        }
      } else {
        res.end('<h1>Authentication Failed</h1>');
        server.close();
      }
    }).listen(7777); // Matches REDIRECT_URI port

    shell.openExternal(authUrl.toString());
  });

  ipcMain.handle('spotify-check-auth', async () => {
    return await verifyOrRefreshToken();
  });
}

async function exchangeCodeForToken(code: string) {
  try {
    const response = await axios.post('https://accounts.spotify.com/api/token', new URLSearchParams({
      client_id: SPOTIFY_CLIENT_ID,
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      code_verifier: codeVerifier,
    }), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });

    saveTokens(response.data);
    return true;
  } catch (error: any) {
    console.error('Spotify Auth Error:', error.response?.data || error.message);
    return false;
  }
}

async function verifyOrRefreshToken() {
  const getSetting = (key: string) => db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
  
  const accessToken = getSetting('spotify_access_token')?.value;
  const refreshToken = getSetting('spotify_refresh_token')?.value;
  const expiry = getSetting('spotify_token_expiry')?.value;

  if (!accessToken || !expiry) {
    return false;
  }

  // Check if token is still valid (give 5 minutes buffer)
  if (parseInt(expiry, 10) > Date.now() + 5 * 60 * 1000) {
    return true; // Still valid
  }

  if (!refreshToken) {
    return false;
  }

  // Need to refresh
  try {
    const response = await axios.post('https://accounts.spotify.com/api/token', new URLSearchParams({
      client_id: SPOTIFY_CLIENT_ID,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    }), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
    });

    saveTokens({
      access_token: response.data.access_token,
      refresh_token: response.data.refresh_token || refreshToken, // Spotify doesn't always return a new refresh token
      expires_in: response.data.expires_in
    });
    
    return true;
  } catch (error: any) {
    console.error('Spotify Refresh Token Error:', error.response?.data || error.message);
    return false;
  }
}

function saveTokens(data: { access_token: string, refresh_token: string, expires_in: number }) {
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('spotify_access_token', data.access_token);
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('spotify_refresh_token', data.refresh_token);
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('spotify_token_expiry', (Date.now() + data.expires_in * 1000).toString());
}
