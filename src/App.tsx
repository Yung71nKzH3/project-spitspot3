import { useState, useEffect } from 'react'
import { 
  Music, 
  List, 
  Mic2, 
  Settings, 
  Layout, 
  Key, 
  Loader2, 
  Sparkles, 
  AlertCircle,
  RefreshCw
} from 'lucide-react'
import { SettingsModal } from './components/SettingsModal'
import { SqlStudio } from './components/SqlStudio'
import { JournalView } from './components/JournalView'
import { SyncProgressBanner, SyncProgressData } from './components/SyncProgressBanner'
import { PlaylistWorkbench } from './components/PlaylistWorkbench'
import './App.css'

interface UserProfile {
  id: string
  displayName: string
  email?: string
  product?: string
  imageUrl?: string | null
}

function App() {
  const [isInitializing, setIsInitializing] = useState(true)
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [user, setUser] = useState<UserProfile | null>(null)
  const [hasClientId, setHasClientId] = useState(false)
  const [isLoggingIn, setIsLoggingIn] = useState(false)
  const [loginError, setLoginError] = useState<string | null>(null)

  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isWorkbenchOpen, setIsWorkbenchOpen] = useState(false)
  const [tracks, setTracks] = useState<any[]>([])
  const [activeView, setActiveView] = useState<'journal' | 'builder'>('journal')
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncProgress, setSyncProgress] = useState<SyncProgressData | null>(null)

  const loadTracks = async () => {
    try {
      const data = await window.ipcRenderer.invoke('get-tracks')
      if (Array.isArray(data)) {
        setTracks(data)
      }
    } catch (err) {
      console.error('Failed to load tracks:', err)
    }
  }

  const checkAuthStatus = async () => {
    try {
      const authResult = await window.ipcRenderer.invoke('check-auth')
      setHasClientId(authResult.hasClientId)
      if (authResult.isLoggedIn) {
        setIsLoggedIn(true)
        setUser(authResult.user)
        await loadTracks()
      } else {
        setIsLoggedIn(false)
        setUser(null)
      }
    } catch (err) {
      console.error('Failed to check auth:', err)
    } finally {
      setIsInitializing(false)
    }
  }

  useEffect(() => {
    checkAuthStatus()

    const onLoggedIn = (_: any, userProfile: UserProfile) => {
      setIsLoggingIn(false)
      setIsLoggedIn(true)
      if (userProfile) setUser(userProfile)
      loadTracks()
    }

    const onSyncProgress = (_: any, data: SyncProgressData) => {
      setSyncProgress(data)
    }

    window.ipcRenderer.on('spotify-logged-in', onLoggedIn)
    window.ipcRenderer.on('sync-progress', onSyncProgress)

    return () => {
      window.ipcRenderer.off('spotify-logged-in', onLoggedIn)
      window.ipcRenderer.off('sync-progress', onSyncProgress)
    }
  }, [])

  const handleLogin = async () => {
    setLoginError(null)
    if (!hasClientId) {
      setIsSettingsOpen(true)
      return
    }

    setIsLoggingIn(true)
    const res = await window.ipcRenderer.invoke('spotify-login')
    if (!res.success) {
      setIsLoggingIn(false)
      if (res.error === 'NO_CLIENT_ID') {
        setIsSettingsOpen(true)
      } else if (res.error === 'TIMEOUT') {
        setLoginError('Authentication timed out. Please try again.')
      } else {
        setLoginError(res.error || 'Failed to authenticate with Spotify.')
      }
    }
  }

  const handleLogout = async () => {
    await window.ipcRenderer.invoke('spotify-logout')
    setIsLoggedIn(false)
    setUser(null)
    setIsSettingsOpen(false)
  }

  const handleSync = async () => {
    setIsSyncing(true)
    try {
      await window.ipcRenderer.invoke('sync-library')
      await loadTracks()
    } catch (err: any) {
      console.error('Sync failed:', err)
    } finally {
      setIsSyncing(false)
    }
  }

  if (isInitializing) {
    return (
      <div className="flex h-screen items-center justify-center bg-black">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="animate-spin text-green-500" size={48} />
          <p className="text-sm font-semibold tracking-wide text-gray-400 uppercase font-mono">
            Loading SpitSpot Pro...
          </p>
        </div>
      </div>
    )
  }

  if (!isLoggedIn) {
    return (
      <div className="relative flex h-screen items-center justify-center bg-black overflow-hidden select-none">
        {/* Ambient Glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-green-500/10 blur-[140px] pointer-events-none rounded-full" />
        <div className="absolute bottom-1/4 left-1/3 w-80 h-80 bg-purple-600/10 blur-[130px] pointer-events-none rounded-full" />

        <div className="relative z-10 text-center max-w-lg px-6">
          <div className="relative inline-block mb-6">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-green-500/20 to-purple-600/20 border border-white/10 flex items-center justify-center mx-auto shadow-2xl backdrop-blur-md">
              <Music size={42} className="text-green-400" />
            </div>
            <Sparkles size={20} className="absolute -top-1 -right-1 text-purple-400 animate-pulse" />
          </div>

          <h1 className="mb-3 text-5xl font-black text-white tracking-tight">SpitSpot Pro</h1>
          <p className="mb-8 text-base text-gray-400 leading-relaxed">
            The Ultimate Local Studio for Spotify Library Intelligence, SQL-Powered Master Playlists & Deep Audio Insights.
          </p>

          {loginError && (
            <div className="mb-6 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2 justify-center">
              <AlertCircle size={16} />
              <span>{loginError}</span>
            </div>
          )}

          <div className="flex flex-col gap-3 max-w-xs mx-auto">
            {isLoggingIn ? (
              <div className="flex items-center justify-center gap-3 py-3.5 px-6 rounded-full bg-white/10 border border-white/20 text-white text-sm font-bold shadow-lg">
                <Loader2 size={18} className="animate-spin text-green-400" />
                <span>Waiting for browser auth...</span>
              </div>
            ) : (
              <button 
                onClick={handleLogin}
                className="btn-primary w-full py-3.5 text-sm font-bold shadow-lg shadow-green-500/20"
              >
                {hasClientId ? 'Login with Spotify' : 'Setup Spotify & Connect'}
              </button>
            )}

            <button
              onClick={() => setIsSettingsOpen(true)}
              className="flex items-center justify-center gap-2 py-2.5 px-4 rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white text-xs font-semibold border border-white/5 transition-colors"
            >
              <Key size={14} />
              <span>{hasClientId ? 'Configure API Settings' : 'Setup Spotify Client ID'}</span>
            </button>
          </div>
          
          <div className="mt-14 flex gap-8 justify-center opacity-60">
            <div className="flex flex-col items-center">
              <Layout size={22} className="text-gray-300" />
              <span className="text-[11px] mt-2 font-medium text-gray-400">Personal Journal</span>
            </div>
            <div className="flex flex-col items-center">
              <List size={22} className="text-gray-300" />
              <span className="text-[11px] mt-2 font-medium text-gray-400">SQL Playlists</span>
            </div>
            <div className="flex flex-col items-center">
              <Mic2 size={22} className="text-gray-300" />
              <span className="text-[11px] mt-2 font-medium text-gray-400">Audio Features</span>
            </div>
          </div>
        </div>

        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          user={user}
          isLoggedIn={isLoggedIn}
          onLogout={handleLogout}
          onSettingsSaved={() => {
            checkAuthStatus()
          }}
        />
      </div>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden bg-black text-white">
      {/* Sidebar */}
      <aside className="sidebar flex flex-col gap-6 w-64 bg-[#0d0d0d] border-r border-white/5 p-5 flex-shrink-0">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-9 h-9 bg-gradient-to-br from-green-500 to-purple-600 rounded-xl flex items-center justify-center shadow-lg shadow-green-500/10">
            <Music size={18} className="text-white" />
          </div>
          <div>
            <span className="font-extrabold text-lg tracking-tight text-white block leading-tight">SpitSpot</span>
            <span className="text-[10px] uppercase font-bold tracking-widest text-green-400 font-mono">Pro Studio</span>
          </div>
        </div>
        
        <nav className="flex flex-col gap-2">
          <div 
            onClick={() => setActiveView('journal')}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-semibold cursor-pointer transition-all ${
              activeView === 'journal' 
                ? 'bg-white/10 text-white shadow-sm' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <Layout size={18} className={activeView === 'journal' ? 'text-green-400' : ''} />
            <span className="text-sm">Music Journal</span>
          </div>

          <div 
            onClick={() => setActiveView('builder')}
            className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl font-semibold cursor-pointer transition-all ${
              activeView === 'builder' 
                ? 'bg-purple-600/20 text-white border border-purple-500/30 shadow-sm' 
                : 'text-gray-400 hover:text-white hover:bg-white/5'
            }`}
          >
            <List size={18} className={activeView === 'builder' ? 'text-purple-400' : ''} />
            <span className="text-sm">SQL Studio</span>
          </div>
        </nav>

        {/* Database Quick Stats */}
        <div className="mt-4 p-3.5 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-gray-400 space-y-2">
          <div className="flex justify-between items-center text-[11px] font-semibold text-gray-300">
            <span>SQLite Database</span>
            <span className="text-green-400 font-mono">{tracks.length} tracks</span>
          </div>
          <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
            <div 
              className="bg-green-500 h-full rounded-full transition-all duration-500" 
              style={{ width: `${Math.min(100, Math.max(10, tracks.length))}%` }} 
            />
          </div>
          <button
            onClick={handleSync}
            disabled={isSyncing}
            className="w-full mt-2 py-2 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={12} className={isSyncing ? 'animate-spin text-green-400' : ''} />
            <span>{isSyncing ? 'Syncing Library...' : 'Deep Sync Library'}</span>
          </button>
        </div>

        {/* User Profile & Pro Settings Footer */}
        <div className="mt-auto border-t border-white/10 pt-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5 overflow-hidden">
              {user?.imageUrl ? (
                <img src={user.imageUrl} alt={user.displayName} className="w-8 h-8 rounded-full border border-green-500/40 object-cover" />
              ) : (
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-xs font-bold text-gray-300">
                  {user?.displayName ? user.displayName.slice(0, 2).toUpperCase() : 'SP'}
                </div>
              )}
              <div className="truncate">
                <p className="text-xs font-bold text-white truncate leading-tight">{user?.displayName || 'Spotify User'}</p>
                <p className="text-[10px] text-green-400 font-medium truncate uppercase font-mono">{user?.product || 'Connected'}</p>
              </div>
            </div>

            <button
              onClick={() => setIsSettingsOpen(true)}
              title="Settings"
              className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <Settings size={17} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content flex-1 p-6 overflow-hidden bg-gradient-to-b from-[#141414] to-black flex flex-col">
        {/* Live Sync Progress Indicator */}
        <SyncProgressBanner progress={syncProgress} onDismiss={() => setSyncProgress(null)} />

        {tracks.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center border-2 border-dashed border-white/5 rounded-3xl p-8 bg-white/[0.01]">
            <div className="w-16 h-16 bg-white/5 rounded-2xl flex items-center justify-center mb-4 text-green-400">
              <Mic2 size={32} />
            </div>
            <h3 className="text-xl font-bold mb-2">Start your collection</h3>
            <p className="text-gray-400 max-w-sm text-sm">
              Sync your Spotify library to start querying, reviewing, and organizing your favorite tracks with SQL.
            </p>
            <button 
              onClick={handleSync}
              className="mt-6 btn-primary py-2.5 px-6 text-xs font-bold"
              disabled={isSyncing}
            >
              {isSyncing ? 'Syncing...' : 'Sync Spotify Library'}
            </button>
          </div>
        ) : activeView === 'journal' ? (
          <JournalView />
        ) : (
          <SqlStudio />
        )}
      </main>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        user={user}
        isLoggedIn={isLoggedIn}
        onLogout={handleLogout}
        onSettingsSaved={() => {
          checkAuthStatus()
        }}
      />

      {/* Playlist Workbench Staging Bench & Drawer */}
      <PlaylistWorkbench
        isOpen={isWorkbenchOpen}
        onToggleOpen={() => setIsWorkbenchOpen(!isWorkbenchOpen)}
      />
    </div>
  )
}

export default App
