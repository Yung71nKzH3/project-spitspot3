import { useState, useEffect } from 'react'
import { Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { Music, List, Mic2, Star, Settings, Layout, Search, PlusCircle, ListOrdered } from 'lucide-react'
import Explore from './components/Explore'
import ScRoll from './components/ScRoll'
import ArtistView from './components/ArtistView'
import AlbumView from './components/AlbumView'
import NodeBuilder from './components/NodeBuilder'
import './App.css'

function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [tracks, setTracks] = useState<any[]>([])
  const [isSyncing, setIsSyncing] = useState(false)
  const [filterText, setFilterText] = useState('')
  const [sortBy, setSortBy] = useState<'review_date' | 'rating' | 'bpm'>('review_date')
  
  useEffect(() => {
    // Check auth on boot
    window.ipcRenderer.invoke('spotify-check-auth').then((isValid: boolean) => {
      if (isValid) {
        setIsLoggedIn(true)
        window.ipcRenderer.invoke('get-tracks').then(setTracks)
      }
    })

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
            onClick={() => navigate('/')}
            className={`flex items-center gap-3 font-semibold cursor-pointer transition-colors ${location.pathname === '/' ? 'text-white' : 'text-gray-400 hover:text-white'}`}
          >
            <Layout size={20} />
            <span>Journal</span>
          </div>
          <div 
            onClick={() => navigate('/explore')}
            className={`flex items-center gap-3 font-semibold cursor-pointer transition-colors ${location.pathname === '/explore' ? 'text-white' : 'text-gray-400 hover:text-white'}`}
          >
            <Search size={20} />
            <span>Explore</span>
          </div>
          <div 
            onClick={() => navigate('/scroll')}
            className={`flex items-center gap-3 font-semibold cursor-pointer transition-colors ${location.pathname === '/scroll' ? 'text-white' : 'text-gray-400 hover:text-white'}`}
          >
            <ListOrdered size={20} />
            <span>ScRoll</span>
          </div>
          <div 
            onClick={() => navigate('/builder')}
            className={`flex items-center gap-3 font-semibold cursor-pointer transition-colors ${location.pathname === '/builder' ? 'text-white' : 'text-gray-400 hover:text-white'}`}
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
        <Routes>
          <Route path="/" element={
            <>
              <header className="flex justify-between items-center mb-8">
                <div>
                  <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Your Dashboard</h2>
                  <h1 className="text-3xl font-black">Music Journal</h1>
                </div>
                <div className="flex items-center gap-4">
                  <input 
                    type="text" 
                    placeholder="Filter by artist or track..." 
                    value={filterText}
                    onChange={(e) => setFilterText(e.target.value)}
                    className="bg-white/5 border border-white/10 rounded-full py-2 px-4 text-sm focus:outline-none focus:border-purple-500"
                  />
                  <select 
                    className="bg-white/5 border border-white/10 rounded-full py-2 px-4 text-sm focus:outline-none focus:border-purple-500 appearance-none text-white cursor-pointer"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as any)}
                  >
                    <option value="review_date">Sort by Latest</option>
                    <option value="rating">Sort by Rating</option>
                    <option value="bpm">Sort by BPM</option>
                  </select>
                  <button className="flex items-center gap-2 px-4 py-2 bg-white/5 hover:bg-white/10 rounded-full text-sm font-semibold transition-colors">
                    <PlusCircle size={16} />
                    New Entry
                  </button>
                </div>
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
                  {tracks
                    .filter(t => t.name.toLowerCase().includes(filterText.toLowerCase()) || t.artist.toLowerCase().includes(filterText.toLowerCase()))
                    .sort((a, b) => {
                      if (sortBy === 'review_date') return new Date(b.review_date).getTime() - new Date(a.review_date).getTime();
                      if (sortBy === 'rating') return b.rating - a.rating;
                      if (sortBy === 'bpm') return b.bpm - a.bpm;
                      return 0;
                    })
                    .map(track => (
                    <div key={track.id} className="glass p-4 rounded-2xl hover:bg-white/5 transition-colors group cursor-pointer">
                      <div className="aspect-square bg-gray-800 rounded-lg mb-4 overflow-hidden relative">
                        {track.image_url ? (
                          <img src={track.image_url} alt={track.name} className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-gray-600">
                            <Music size={40} />
                          </div>
                        )}
                        {track.rating && (
                          <div className="absolute top-2 right-2 bg-black/80 backdrop-blur-md px-2 py-1 rounded-lg flex items-center gap-1 border border-white/10 shadow-xl">
                            <Star size={12} className="text-yellow-500 fill-yellow-500" />
                            <span className="text-xs font-bold">{track.rating}</span>
                          </div>
                        )}
                      </div>
                      <h3 className="font-bold truncate">{track.name}</h3>
                      <p 
                        className="text-gray-400 text-sm truncate hover:text-white transition-colors"
                        onClick={(e) => { e.stopPropagation(); navigate(`/artist/${encodeURIComponent(track.artist)}`); }}
                      >
                        {track.artist}
                      </p>
                      
                      {track.comment && (
                        <p className="mt-3 text-xs text-gray-400 italic bg-white/5 p-2 rounded-lg truncate border border-white/5">"{track.comment}"</p>
                      )}
                      
                      <div className="flex flex-wrap gap-2 mt-3">
                        {track.bpm > 0 && <span className="text-[10px] font-mono text-purple-400 bg-purple-400/10 px-2 py-1 rounded">{Math.round(track.bpm)} BPM</span>}
                        {track.release_year && <span className="text-[10px] font-mono text-green-400 bg-green-400/10 px-2 py-1 rounded">{track.release_year}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          } />

          <Route path="/explore" element={<Explore />} />
          <Route path="/scroll" element={<ScRoll />} />
          <Route path="/artist/:name" element={<ArtistView />} />
          <Route path="/album/:name" element={<AlbumView />} />
          
          <Route path="/builder" element={
            <div className="h-full flex flex-col">
              <header className="mb-8">
                <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Power Tools</h2>
                <h1 className="text-3xl font-black">SpitSpot Builder</h1>
              </header>
              <NodeBuilder />
            </div>
          } />
        </Routes>
      </main>
    </div>
  )
}

export default App