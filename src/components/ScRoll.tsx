import { useState, useEffect } from 'react';
import { Play, Music, Star, ArrowUpDown } from 'lucide-react';

export default function ScRoll() {
  const [tracks, setTracks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sortConfig, setSortConfig] = useState<{ key: string, direction: 'asc' | 'desc' } | null>(null);

  useEffect(() => {
    fetchUnratedTracks();
  }, []);

  const fetchUnratedTracks = async () => {
    setIsLoading(true);
    const data = await window.ipcRenderer.invoke('get-unrated-tracks');
    setTracks(data);
    setIsLoading(false);
  };

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc';
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedTracks = [...tracks].sort((a, b) => {
    if (!sortConfig) return 0;
    
    if (a[sortConfig.key] < b[sortConfig.key]) {
      return sortConfig.direction === 'asc' ? -1 : 1;
    }
    if (a[sortConfig.key] > b[sortConfig.key]) {
      return sortConfig.direction === 'asc' ? 1 : -1;
    }
    return 0;
  });

  const openInSpotify = (uri: string) => {
    window.ipcRenderer.invoke('open-external', uri);
  };

  const submitReview = async (trackId: string, rating: number) => {
    // Optimistic UI update
    setTracks(tracks.filter(t => t.id !== trackId));
    
    // Save to DB
    await window.ipcRenderer.invoke('add-review', {
      trackId,
      rating,
      comment: ''
    });
  };

  return (
    <div className="h-full flex flex-col">
      <header className="mb-6 flex justify-between items-end">
        <div>
          <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Queue</h2>
          <h1 className="text-3xl font-black">ScRoll</h1>
        </div>
        <div className="text-sm text-gray-500 font-bold bg-white/5 px-4 py-2 rounded-lg border border-white/5">
          {tracks.length} Unrated Tracks
        </div>
      </header>

      <div className="flex-1 bg-[#1e1e1e] border border-white/5 rounded-2xl overflow-hidden flex flex-col">
        {isLoading ? (
          <div className="flex-1 flex items-center justify-center text-gray-500">Loading your history...</div>
        ) : tracks.length === 0 ? (
          <div className="flex-1 flex items-center justify-center text-gray-500 flex-col gap-2">
            <Star size={32} className="text-yellow-500/50" />
            <p>You're all caught up! Go explore to find more music.</p>
          </div>
        ) : (
          <div className="flex-1 overflow-auto rounded-xl">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="sticky top-0 bg-[#282828] text-gray-400 border-b border-white/5 z-10 shadow-md">
                <tr>
                  <th className="p-4 font-bold whitespace-nowrap">Track</th>
                  <th className="p-4 font-bold cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('artist')}>
                    <div className="flex items-center gap-1">Artist <ArrowUpDown size={12} /></div>
                  </th>
                  <th className="p-4 font-bold cursor-pointer hover:text-white transition-colors" onClick={() => handleSort('album')}>
                    <div className="flex items-center gap-1">Album <ArrowUpDown size={12} /></div>
                  </th>
                  <th className="p-4 font-bold text-center">Quick Rate</th>
                </tr>
              </thead>
              <tbody>
                {sortedTracks.map((track) => (
                  <tr key={track.id} className="border-b border-white/5 hover:bg-white/5 transition-colors group">
                    <td className="p-3">
                      <div className="flex items-center gap-3">
                        <div className="relative w-10 h-10 rounded overflow-hidden flex-shrink-0 bg-black cursor-pointer" onClick={() => openInSpotify(track.uri)}>
                          {track.image_url ? (
                            <img src={track.image_url} alt={track.name} className="w-full h-full object-cover opacity-80 group-hover:opacity-40 transition-opacity" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center"><Music size={16} className="text-gray-600" /></div>
                          )}
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 drop-shadow-lg">
                            <Play fill="white" size={16} />
                          </div>
                        </div>
                        <div className="font-bold text-white max-w-[250px] truncate" title={track.name}>{track.name}</div>
                      </div>
                    </td>
                    <td className="p-3 text-gray-300 max-w-[200px] truncate" title={track.artist}>{track.artist}</td>
                    <td className="p-3 text-gray-400 max-w-[200px] truncate" title={track.album}>{track.album}</td>
                    <td className="p-3">
                      <div className="flex items-center justify-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            onClick={() => submitReview(track.id, star)}
                            className="p-1 text-gray-600 hover:text-yellow-400 hover:scale-125 transition-all focus:outline-none"
                            title={`Rate ${star} Stars`}
                          >
                            <Star size={18} className="hover:fill-yellow-400" />
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
