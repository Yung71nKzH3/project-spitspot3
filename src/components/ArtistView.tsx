import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, Music, Star, ArrowLeft } from 'lucide-react';

export default function ArtistView() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const [tracks, setTracks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (name) {
      window.ipcRenderer.invoke('get-artist', name).then(data => {
        setTracks(data);
        setIsLoading(false);
      });
    }
  }, [name]);

  const openInSpotify = (uri: string) => {
    window.ipcRenderer.invoke('open-external', uri);
  };

  const calculateAverageRating = () => {
    const ratedTracks = tracks.filter(t => t.rating);
    if (ratedTracks.length === 0) return 0;
    const sum = ratedTracks.reduce((acc, t) => acc + t.rating, 0);
    return (sum / ratedTracks.length).toFixed(1);
  };

  if (isLoading) return <div className="p-8 text-gray-500">Loading artist profile...</div>;

  return (
    <div className="h-full flex flex-col">
      <header className="mb-8 flex items-start gap-6">
        <button 
          onClick={() => navigate(-1)}
          className="p-3 bg-white/5 hover:bg-white/10 rounded-full transition-colors mt-1"
        >
          <ArrowLeft size={20} />
        </button>
        <div className="flex-1">
          <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Artist Profile</h2>
          <h1 className="text-5xl font-black mb-4">{name}</h1>
          
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-xl border border-white/5">
              <span className="text-gray-400 text-sm">Library Tracks:</span>
              <span className="font-bold">{tracks.length}</span>
            </div>
            <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-xl border border-white/5">
              <span className="text-gray-400 text-sm">Avg Rating:</span>
              <Star size={14} className="text-yellow-500 fill-yellow-500" />
              <span className="font-bold">{calculateAverageRating()}</span>
            </div>
          </div>
        </div>
      </header>

      <div className="flex-1 overflow-auto rounded-xl bg-[#1e1e1e] border border-white/5 p-4">
        <h3 className="font-bold text-xl mb-4 border-b border-white/5 pb-4">Library Tracks</h3>
        <div className="flex flex-col gap-2">
          {tracks.map(track => (
            <div key={track.id} className="group flex items-center gap-4 p-3 hover:bg-white/5 rounded-xl transition-colors">
              <div className="w-12 h-12 bg-gray-800 rounded overflow-hidden flex-shrink-0 cursor-pointer relative" onClick={() => openInSpotify(track.uri)}>
                {track.image_url ? (
                  <img src={track.image_url} alt={track.name} className="w-full h-full object-cover opacity-80 group-hover:opacity-40 transition-opacity" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-600">
                    <Music size={20} />
                  </div>
                )}
                <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100">
                  <Play fill="white" size={16} />
                </div>
              </div>
              <div className="flex-1 min-w-0 flex flex-col justify-center">
                <h3 className="font-bold text-base truncate">{track.name}</h3>
                <p 
                  className="text-gray-400 text-sm truncate cursor-pointer hover:underline hover:text-white transition-colors"
                  onClick={() => navigate(`/album/${encodeURIComponent(track.album)}`)}
                >
                  {track.album}
                </p>
              </div>
              <div className="flex items-center gap-4">
                {track.rating ? (
                   <div className="flex items-center gap-1 bg-black/50 px-3 py-1.5 rounded-lg border border-white/5">
                     <Star size={14} className="text-yellow-500 fill-yellow-500" />
                     <span className="text-sm font-bold">{track.rating}</span>
                   </div>
                ) : (
                  <span className="text-xs text-gray-600 font-bold uppercase tracking-wider">Unrated</span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
