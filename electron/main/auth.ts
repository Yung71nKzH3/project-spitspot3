import { BrowserWindow, ipcMain, shell } from 'electron';
import axios from 'axios';
import crypto from 'node:crypto';
import http from 'node:http';
import { getSetting, setSetting, deleteSetting } from './db';

const DEFAULT_REDIRECT_URI = 'http://127.0.0.1:8888/callback';
const CALLBACK_PORT = 8888;

export function getClientId(): string {
  const customId = getSetting('spotify_client_id');
  if (customId && customId.trim()) return customId.trim();
  const envId = process.env.VITE_SPOTIFY_CLIENT_ID;
  if (envId && envId.trim() && envId !== 'YOUR_CLIENT_ID_HERE') return envId.trim();
  return '';
}

export function getRedirectUri(): string {
  return getSetting('spotify_redirect_uri') || DEFAULT_REDIRECT_URI;
}

function generateCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

function generateCodeChallenge(verifier: string) {
  return crypto.createHash('sha256').update(verifier).digest('base64url');
}

let activeAuthServer: http.Server | null = null;
let codeVerifier: string = '';

export async function refreshSpotifyToken(): Promise<string | null> {
  const refreshToken = getSetting('spotify_refresh_token');
  const clientId = getClientId();

  if (!refreshToken || !clientId) {
    return null;
  }

  try {
    const response = await axios.post(
      'https://accounts.spotify.com/api/token',
      new URLSearchParams({
        client_id: clientId,
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }
    );

    const { access_token, refresh_token: newRefreshToken, expires_in } = response.data;
    setSetting('spotify_access_token', access_token);
    if (newRefreshToken) {
      setSetting('spotify_refresh_token', newRefreshToken);
    }
    setSetting('spotify_token_expiry', (Date.now() + expires_in * 1000).toString());

    return access_token;
  } catch (error: any) {
    console.error('Spotify Token Refresh Error:', error.response?.data || error.message);
    return null;
  }
}

export async function getValidAccessToken(): Promise<string | null> {
  const token = getSetting('spotify_access_token');
  const expiryStr = getSetting('spotify_token_expiry');

  if (!token || !expiryStr) {
    return null;
  }

  const expiry = parseInt(expiryStr, 10);
  // If token expires in more than 60 seconds, it's valid
  if (expiry > Date.now() + 60 * 1000) {
    return token;
  }

  // Token is expired or expiring soon, refresh it
  return await refreshSpotifyToken();
}

export async function fetchUserProfile(accessToken: string) {
  try {
    const res = await axios.get('https://api.spotify.com/v1/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    const profile = {
      id: res.data.id,
      displayName: res.data.display_name || res.data.id,
      email: res.data.email,
      product: res.data.product,
      imageUrl: res.data.images?.[0]?.url || null,
      uri: res.data.uri,
    };
    setSetting('spotify_user_profile', JSON.stringify(profile));
    return profile;
  } catch (err: any) {
    console.error('Fetch User Profile Error:', err.response?.data || err.message);
    const cached = getSetting('spotify_user_profile');
    return cached ? JSON.parse(cached) : null;
  }
}

export function setupAuthHandlers(mainWindow: BrowserWindow) {
  ipcMain.removeHandler('check-auth');
  ipcMain.handle('check-auth', async () => {
    const clientId = getClientId();
    const token = await getValidAccessToken();

    if (!token) {
      return {
        isLoggedIn: false,
        hasClientId: Boolean(clientId),
        clientId,
        user: null,
      };
    }

    const cachedProfile = getSetting('spotify_user_profile');
    let user = cachedProfile ? JSON.parse(cachedProfile) : null;

    if (!user) {
      user = await fetchUserProfile(token);
    }

    return {
      isLoggedIn: true,
      hasClientId: Boolean(clientId),
      clientId,
      user,
    };
  });

  ipcMain.removeHandler('spotify-login');
  ipcMain.handle('spotify-login', async () => {
    const clientId = getClientId();
    if (!clientId) {
      return { success: false, error: 'NO_CLIENT_ID' };
    }

    const redirectUri = getRedirectUri();
    codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);

    const authUrl = new URL('https://accounts.spotify.com/authorize');
    authUrl.searchParams.set('client_id', clientId);
    authUrl.searchParams.set('response_type', 'code');
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('code_challenge_method', 'S256');
    authUrl.searchParams.set('code_challenge', codeChallenge);
    authUrl.searchParams.set(
      'scope',
      'user-read-private user-read-email user-library-read playlist-read-private playlist-read-collaborative playlist-modify-public playlist-modify-private user-top-read'
    );

    // Close any previous pending auth server
    if (activeAuthServer) {
      try {
        activeAuthServer.close();
      } catch {
        // ignore
      }
      activeAuthServer = null;
    }

    return new Promise((resolve) => {
      let timeoutId: NodeJS.Timeout;

      activeAuthServer = http.createServer(async (req, res) => {
        try {
          const url = new URL(req.url!, `http://${req.headers.host}`);
          const code = url.searchParams.get('code');
          const error = url.searchParams.get('error');

          if (code) {
            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end(`
              <!DOCTYPE html>
              <html>
                <head>
                  <title>SpitSpot Pro - Connected</title>
                  <style>
                    body {
                      background: #121212;
                      color: #fff;
                      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
                      display: flex;
                      align-items: center;
                      justify-content: center;
                      height: 100vh;
                      margin: 0;
                    }
                    .card {
                      background: #1e1e1e;
                      padding: 40px;
                      border-radius: 16px;
                      border: 1px solid rgba(255, 255, 255, 0.1);
                      text-align: center;
                      box-shadow: 0 8px 32px rgba(0,0,0,0.4);
                    }
                    h1 { color: #1DB954; margin: 0 0 12px; font-size: 28px; }
                    p { color: #b3b3b3; margin: 0; font-size: 16px; }
                  </style>
                </head>
                <body>
                  <div class="card">
                    <h1>Authentication Successful!</h1>
                    <p>You are connected to Spotify. You can close this tab and return to SpitSpot Pro.</p>
                  </div>
                  <script>
                    setTimeout(() => window.close(), 2500);
                  </script>
                </body>
              </html>
            `);

            if (activeAuthServer) {
              activeAuthServer.close();
              activeAuthServer = null;
            }
            clearTimeout(timeoutId);

            const tokenResult = await exchangeCodeForToken(code, clientId, redirectUri);
            if (tokenResult) {
              const userProfile = await fetchUserProfile(tokenResult);
              mainWindow.webContents.send('spotify-logged-in', userProfile);
              resolve({ success: true });
            } else {
              resolve({ success: false, error: 'TOKEN_EXCHANGE_FAILED' });
            }
          } else {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end(`
              <!DOCTYPE html>
              <html>
                <body style="background:#121212;color:#ff5555;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;">
                  <div style="background:#1e1e1e;padding:30px;border-radius:12px;text-align:center;">
                    <h2>Authentication Denied or Failed</h2>
                    <p style="color:#aaa;">${error || 'Unknown error occurred.'}</p>
                  </div>
                </body>
              </html>
            `);
            if (activeAuthServer) {
              activeAuthServer.close();
              activeAuthServer = null;
            }
            clearTimeout(timeoutId);
            resolve({ success: false, error: error || 'AUTH_DENIED' });
          }
        } catch (e: any) {
          if (activeAuthServer) {
            activeAuthServer.close();
            activeAuthServer = null;
          }
          clearTimeout(timeoutId);
          resolve({ success: false, error: e.message });
        }
      });

      activeAuthServer.on('error', (err: any) => {
        console.error('Auth server error:', err);
        clearTimeout(timeoutId);
        resolve({ success: false, error: `SERVER_ERROR: ${err.message}` });
      });

      activeAuthServer.listen(CALLBACK_PORT, () => {
        shell.openExternal(authUrl.toString());
      });

      // Auto close after 3 minutes if no response
      timeoutId = setTimeout(() => {
        if (activeAuthServer) {
          activeAuthServer.close();
          activeAuthServer = null;
        }
        resolve({ success: false, error: 'TIMEOUT' });
      }, 180000);
    });
  });

  ipcMain.removeHandler('spotify-logout');
  ipcMain.handle('spotify-logout', async () => {
    deleteSetting('spotify_access_token');
    deleteSetting('spotify_refresh_token');
    deleteSetting('spotify_token_expiry');
    deleteSetting('spotify_user_profile');
    return { success: true };
  });

  ipcMain.removeHandler('get-settings');
  ipcMain.handle('get-settings', async () => {
    return {
      clientId: getClientId(),
      redirectUri: getRedirectUri(),
    };
  });

  ipcMain.removeHandler('save-settings');
  ipcMain.handle('save-settings', async (_, newSettings: { clientId?: string; redirectUri?: string }) => {
    if (typeof newSettings.clientId === 'string') {
      setSetting('spotify_client_id', newSettings.clientId.trim());
    }
    if (typeof newSettings.redirectUri === 'string') {
      setSetting('spotify_redirect_uri', newSettings.redirectUri.trim());
    }
    return { success: true };
  });
}

async function exchangeCodeForToken(code: string, clientId: string, redirectUri: string): Promise<string | null> {
  try {
    const response = await axios.post(
      'https://accounts.spotify.com/api/token',
      new URLSearchParams({
        client_id: clientId,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
        code_verifier: codeVerifier,
      }),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      }
    );

    const { access_token, refresh_token, expires_in } = response.data;

    setSetting('spotify_access_token', access_token);
    if (refresh_token) {
      setSetting('spotify_refresh_token', refresh_token);
    }
    setSetting('spotify_token_expiry', (Date.now() + expires_in * 1000).toString());

    return access_token;
  } catch (error: any) {
    console.error('Spotify Auth Code Exchange Error:', error.response?.data || error.message);
    return null;
  }
}
