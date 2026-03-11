import { useState, useEffect } from 'react'
import { Music, List, Mic2, Star, Settings, Layout, Search, PlusCircle } from 'lucide-react'
import './App.css'

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [tracks, setTracks] = useState<any[]>([])
  const [activeView, setActiveView] = useState<'journal' | 'builder'>('journal')
  const [isSyncing, setIsSyncing] = useState(false)

  useEffect(() => {
    // Initial data fetch
    window.ipcRenderer.invoke('get-tracks').then(setTracks)

    const callback = () => {
      setIsLoggedIn(true)
      // Fetch data after login
      window.ipcRenderer.invoke('get-tracks').then(setTracks)
    }

    window.ipcRenderer.on('spotify-logged-in', callback)

    return () => {
      window.ipcRenderer.off('spotify-logged-in', callback)
    }
  }, [])

  const handleLogin = () => {
    window.ipcRenderer.invoke('spotify-login')
  }

  const handleSync = async () => {
    setIsSyncing(true)
    await window.ipcRenderer.invoke('sync-library')
    const updatedTracks = await window.ipcRenderer.invoke('get-tracks')
    setTracks(updatedTracks)
    setIsSyncing(false)
  }

  if (!isLoggedIn) {
    return (
      <div className="flex h-screen items-center justify-center bg-black">
        <div className="text-center">
          <Music size={80} className="mx-auto mb-6 text-green-500" />
          <h1 className="mb-4 text-5xl font-black text-white">SpitSpot Pro</h1>
          <p className="mb-8 text-xl text-gray-400">The Ultimate Studio for Music Discovery & Playlist Crafting</p>
          <button 
            onClick={handleLogin}
            className="btn-primary"
          >
            Login with Spotify
          </button>
          
          <div className="mt-12 flex gap-8 justify-center opacity-50">
            <div className="flex flex-col items-center">
              <Layout size={24} />
              <span className="text-xs mt-2">Personal Journal</span>
            </div>
            <div className="flex flex-col items-center">
              <List size={24} />
              <span className="text-xs mt-2">SQL Playlists</span>
            </div>
            <div className="flex flex-col items-center">
              <Mic2 size={24} />
              <span className="text-xs mt-2">Deep Insights</span>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside className="sidebar flex flex-col gap-6">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 bg-purple-600 rounded-lg flex items-center justify-center">
            <Music size={18} />
          </div>
          <span className="font-bold text-xl tracking-tight">SpitSpot</span>
        </div>
        
        <nav className="flex flex-col gap-4">
          <div 
            onClick={() => setActiveView('journal')}
            className={`flex items-center gap-3 font-semibold cursor-pointer transition-colors ${activeView === 'journal' ? 'text-white' : 'text-gray-400 hover:text-white'}`}
          >
            <Layout size={20} />
            <span>Journal</span>
          </div>
          <div className="flex items-center gap-3 text-gray-400 font-semibold cursor-pointer hover:text-white transition-colors">
            <Search size={20} />
            <span>Explore</span>
          </div>
          <div 
            onClick={() => setActiveView('builder')}
            className={`flex items-center gap-3 font-semibold cursor-pointer transition-colors ${activeView === 'builder' ? 'text-white' : 'text-gray-400 hover:text-white'}`}
          >
            <List size={20} />
            <span>Power Builder</span>
          </div>
        </nav>

        <div className="mt-auto">
          <div className="flex items-center gap-3 text-gray-400 font-semibold cursor-pointer hover:text-white transition-colors">
            <Settings size={20} />
            <span>Pro Settings</span>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="main-content flex-1">
        {activeView === 'journal' ? (
          <>
            <header className="flex justify-between items-center mb-8">
              <div>
                <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Your Dashboard</h2>
                <h1 className="text-3xl font-black">Music Journal</h1>
              </div>
              <button className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-full text-sm font-semibold transition-colors">
                <PlusCircle size={16} />
                New Entry
              </button>
            </header>

            {tracks.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[60vh] text-center border-2 border-dashed border-white/5 rounded-3xl">
                <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
                  <Mic2 className="text-gray-500" />
                </div>
                <h3 className="text-xl font-bold mb-2">Start your collection</h3>
                <p className="text-gray-500 max-w-sm">Sync your Spotify library to start logging, reviewing and rating your favorite tracks.</p>
                <button 
                  onClick={handleSync}
                  className="mt-6 btn-secondary"
                  disabled={isSyncing}
                >
                  {isSyncing ? 'Syncing...' : 'Sync Library'}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {tracks.map(track => (
                  <div key={track.id} className="glass p-4 rounded-2xl hover:bg-white/5 transition-colors group cursor-pointer">
                    <div className="aspect-square bg-gray-800 rounded-lg mb-4 overflow-hidden">
                      {track.image_url ? (
                        <img src={track.image_url} alt={track.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-600">
                          <Music size={40} />
                        </div>
                      )}
                    </div>
                    <h3 className="font-bold truncate">{track.name}</h3>
                    <p className="text-gray-400 text-sm truncate">{track.artist}</p>
                    <div className="flex items-center gap-1 mt-3">
                      <Star size={14} className="text-yellow-500 fill-yellow-500" />
                      <span className="text-xs font-bold">Unrated</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="h-full flex flex-col">
            <header className="mb-8">
              <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Power Tools</h2>
              <h1 className="text-3xl font-black">SQL Playlist Builder</h1>
            </header>
            
            <div className="flex-1 bg-[#1e1e1e] rounded-2xl border border-white/5 p-6 font-mono text-sm overflow-hidden flex flex-col">
              <div className="flex items-center gap-2 mb-4 text-gray-500 border-b border-white/5 pb-4">
                <span className="text-purple-400">SELECT</span> uri <span className="text-purple-400">FROM</span> tracks <span className="text-purple-400">WHERE</span> artist = <span className="text-green-400">'Bad Bunny'</span>
              </div>
              <textarea 
                className="flex-1 bg-transparent border-none outline-none resize-none text-gray-300"
                placeholder="-- Write your custom SQL query here..."
                defaultValue={"SELECT uri FROM tracks \nWHERE artist = 'Bad Bunny' \nORDER BY play_count DESC \nLIMIT 25"}
              />
              <div className="mt-4 flex justify-between items-center">
                <span className="text-xs text-gray-600">Pro Tip: Use the 'tracks' and 'reviews' tables for complex joins.</span>
                <button className="btn-primary py-2 px-6 text-xs">Run Query</button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

export default App