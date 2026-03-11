import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { Play, Music, Star, ArrowLeft } from 'lucide-react';

export default function AlbumView() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const [tracks, setTracks] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (name) {
      window.ipcRenderer.invoke('get-album', name).then(data => {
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

  if (isLoading) return <div className="p-8 text-gray-500">Loading album details...</div>;
  if (!tracks.length) return <div className="p-8 text-gray-500">Album not found in library.</div>;

  const firstTrack = tracks[0];

  return (
    <div className="h-full flex flex-col">
      <header className="mb-8 flex items-start gap-6">
        <button 
          onClick={() => navigate(-1)}
          className="p-3 bg-white/5 hover:bg-white/10 rounded-full transition-colors mt-1"
        >
          <ArrowLeft size={20} />
        </button>
        
        <div className="w-40 h-40 bg-gray-800 rounded-xl overflow-hidden shadow-2xl flex-shrink-0">
           {firstTrack?.image_url ? (
             <img src={firstTrack.image_url} alt={name} className="w-full h-full object-cover" />
           ) : (
             <div className="w-full h-full flex items-center justify-center text-gray-600">
               <Music size={40} />
             </div>
           )}
        </div>

        <div className="flex-1 flex flex-col justify-center h-40">
          <h2 className="text-sm uppercase tracking-widest text-gray-500 mb-1">Album</h2>
          <h1 className="text-4xl font-black mb-2 line-clamp-2">{name}</h1>
          <p 
            className="text-xl font-bold text-gray-400 hover:text-white cursor-pointer transition-colors mb-4 w-fit"
            onClick={() => navigate(`/artist/${encodeURIComponent(firstTrack?.artist)}`)}
          >
            {firstTrack?.artist}
          </p>
          
          <div className="flex items-center gap-6 mt-auto">
            <div className="flex items-center gap-2 bg-white/5 px-4 py-2 rounded-xl border border-white/5">
              <span className="text-gray-400 text-sm">Tracks:</span>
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
        <h3 className="font-bold text-xl mb-4 border-b border-white/5 pb-4">Tracklist</h3>
        <div className="flex flex-col gap-2">
          {tracks.map(track => (
            <div key={track.id} className="group flex items-center gap-4 p-3 hover:bg-white/5 rounded-xl transition-colors">
              <div className="w-10 h-10 flex items-center justify-center text-gray-500 font-mono text-sm group-hover:bg-white/10 rounded cursor-pointer transition-colors" onClick={() => openInSpotify(track.uri)}>
                <span className="group-hover:hidden"><Music size={14} /></span>
                <Play size={14} className="hidden group-hover:block fill-white text-white" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="font-bold text-base truncate">{track.name}</h3>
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
