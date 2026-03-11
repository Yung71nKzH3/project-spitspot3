import { useState } from 'react';
import { Search, Play, Music } from 'lucide-react';

export default function Explore() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [error, setError] = useState('');

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;

    setIsSearching(true);
    setError('');
    
    try {
      const response = await window.ipcRenderer.invoke('search-spotify', query);
      if (response.success) {
        setResults(response.data);
      } else {
        setError(response.error || 'Failed to search');
      }
    } catch (err: any) {
      setError(err.message || 'IPC error');
    } finally {
      setIsSearching(false);
    }
  };

  const openInSpotify = (uri: string) => {
    window.ipcRenderer.invoke('open-external', uri);
  };

  return (
    <div className="h-full flex flex-col">
      <header className="mb-8">
        <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Discover</h2>
        <h1 className="text-3xl font-black">Search Spotify</h1>
      </header>

      <form onSubmit={handleSearch} className="mb-8 relative max-w-2xl">
        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
        <input 
          type="text" 
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for songs, artists, or albums..." 
          className="w-full bg-[#1e1e1e] border border-white/10 rounded-full py-4 pl-12 pr-6 text-white focus:outline-none focus:border-green-500 transition-colors placeholder-gray-500 font-medium"
        />
        <button 
          type="submit" 
          disabled={isSearching}
          className="absolute right-2 top-1/2 -translate-y-1/2 btn-primary py-2 px-6"
        >
          {isSearching ? 'Searching...' : 'Search'}
        </button>
      </form>

      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-xl mb-8">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto pr-4">
        <div className="flex flex-col gap-2">
          {results.map((track) => (
            <div key={track.id} className="group flex items-center gap-4 p-3 hover:bg-white/5 rounded-xl transition-colors">
              <div className="w-12 h-12 bg-gray-800 rounded overflow-hidden flex-shrink-0">
                {track.image_url ? (
                  <img src={track.image_url} alt={track.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-600">
                    <Music size={20} />
                  </div>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base truncate">{track.name}</h3>
                <p className="text-gray-400 text-sm truncate">{track.artist} • {track.album}</p>
              </div>
              <button 
                onClick={() => openInSpotify(track.uri)}
                className="opacity-0 group-hover:opacity-100 flex items-center gap-2 px-4 py-2 bg-white text-black rounded-full text-xs font-bold hover:scale-105 transition-all"
              >
                <Play size={14} className="fill-black" />
                Listen
              </button>
            </div>
          ))}

          {results.length === 0 && !isSearching && query && (
             <div className="text-center py-20 text-gray-500">
                No results found for "{query}"
             </div>
          )}
        </div>
      </div>
    </div>
  );
}
