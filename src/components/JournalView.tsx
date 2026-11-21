import React, { useState, useEffect, useMemo } from 'react';
import { 
  Music, 
  Search, 
  Disc, 
  Layers, 
  Star, 
  ChevronRight, 
  Clock, 
  Sparkles, 
  Flame, 
  User, 
  Plus, 
  Check, 
  Trophy, 
  Globe, 
  Loader2, 
  PlayCircle,
  Zap,
  Bookmark,
  Share2
} from 'lucide-react';
import { TrackDetailModal } from './TrackDetailModal';
import { FocusRatingDeck, FocusDeckTrack } from './FocusRatingDeck';
import { CatalogScannerModal } from './CatalogScannerModal';

interface ArtistSummary {
  artist: string;
  track_count: number;
  album_count: number;
  image_url?: string | null;
  avg_rating?: number | null;
  reviewed_count?: number;
  is_tracked?: number;
  last_scanned_at?: string | null;
}

interface TrackItem {
  id: string;
  name: string;
  artist: string;
  album: string;
  album_type?: string;
  track_number?: number;
  disc_number?: number;
  duration_ms?: number;
  release_year?: number;
  tempo?: number;
  energy?: number;
  danceability?: number;
  popularity?: number;
  uri: string;
  image_url?: string | null;
  user_rating?: number | null;
  user_comment?: string | null;
  explicit?: number;
}

function formatDuration(ms?: number | null): string {
  if (!ms) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

export const JournalView: React.FC = () => {
  const [artists, setArtists] = useState<ArtistSummary[]>([]);
  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const [artistTracks, setArtistTracks] = useState<TrackItem[]>([]);
  const [isLoadingTracks, setIsLoadingTracks] = useState(false);

  const [artistSearch, setArtistSearch] = useState('');
  const [directoryFilter, setDirectoryFilter] = useState<'all' | 'starred'>('all');
  const [isScanHubOpen, setIsScanHubOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'releases' | 'hall-of-fame'>('releases');
  const [releaseTypeFilter, setReleaseTypeFilter] = useState<'all' | 'album' | 'single' | 'compilation'>('all');
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [selectedTrack, setSelectedTrack] = useState<TrackItem | null>(null);
  const [addedNotice, setAddedNotice] = useState<string | null>(null);

  // Focus Rating Deck State
  const [isRatingDeckOpen, setIsRatingDeckOpen] = useState(false);
  const [ratingDeckTitle, setRatingDeckTitle] = useState('');
  const [ratingDeckTracks, setRatingDeckTracks] = useState<FocusDeckTrack[]>([]);

  // Deep Scan Spotify Catalog State
  const [isDeepScanning, setIsDeepScanning] = useState(false);
  const [deepScanMessage, setDeepScanMessage] = useState<string | null>(null);

  // Hall of Fame State
  const [hofTier, setHofTier] = useState<3 | 5 | 10 | 25 | 50 | 100>(10);
  const [hofScope, setHofScope] = useState<'artist' | 'all'>('artist');
  const [hofTracks, setHofTracks] = useState<TrackItem[]>([]);
  const [isLoadingHof, setIsLoadingHof] = useState(false);

  const handleAddTracksToWorkbench = async (trackIds: string[]) => {
    try {
      const active = await window.ipcRenderer.invoke('get-active-staged-playlist');
      if (active?.playlist) {
        await window.ipcRenderer.invoke('add-to-staged-playlist', {
          playlistId: active.playlist.id,
          trackIds,
        });
        window.dispatchEvent(new Event('workbench-updated'));
        setAddedNotice(`Staged ${trackIds.length} track${trackIds.length === 1 ? '' : 's'} in workbench!`);
        setTimeout(() => setAddedNotice(null), 2500);
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Load all artists summary from SQLite
  const loadArtists = async () => {
    try {
      const data = await window.ipcRenderer.invoke('get-artists-summary');
      if (Array.isArray(data)) {
        setArtists(data);
        if (data.length > 0 && !selectedArtist) {
          setSelectedArtist(data[0].artist);
        }
      }
    } catch (err) {
      console.error('Failed to load artists summary:', err);
    }
  };

  const loadArtistReleases = (artistName: string) => {
    setIsLoadingTracks(true);
    window.ipcRenderer
      .invoke('get-artist-releases', artistName)
      .then((tracks: TrackItem[]) => {
        setArtistTracks(tracks || []);
      })
      .catch(console.error)
      .finally(() => setIsLoadingTracks(false));
  };

  const loadHallOfFame = async () => {
    setIsLoadingHof(true);
    try {
      const tracks = await window.ipcRenderer.invoke('get-top-rated-tracks', {
        limit: hofTier,
        artistName: hofScope === 'artist' ? selectedArtist : undefined,
      });
      setHofTracks(tracks || []);
    } catch (err) {
      console.error('Failed to load top rated tracks:', err);
    } finally {
      setIsLoadingHof(false);
    }
  };

  useEffect(() => {
    loadArtists();
  }, []);

  // When selected artist changes, fetch their releases
  useEffect(() => {
    if (selectedArtist) {
      loadArtistReleases(selectedArtist);
    }
  }, [selectedArtist]);

  // When Hall of Fame parameters change
  useEffect(() => {
    if (viewMode === 'hall-of-fame') {
      loadHallOfFame();
    }
  }, [viewMode, hofTier, hofScope, selectedArtist]);

  // Deep Scan Spotify Catalog Handler
  const handleDeepScanArtist = async () => {
    if (!selectedArtist || isDeepScanning) return;
    setIsDeepScanning(true);
    setDeepScanMessage(`Scanning Spotify for "${selectedArtist}" complete catalog...`);

    try {
      const res = await window.ipcRenderer.invoke('fetch-artist-discography', selectedArtist);
      if (res.success) {
        setDeepScanMessage(
          `Success! Added ${res.tracksAdded} new songs across ${res.albumsCount} albums/singles (${res.totalTracks} total in database).`
        );
        loadArtistReleases(selectedArtist);
        loadArtists();
      } else {
        setDeepScanMessage(`Scan error: ${res.error || 'Failed to scan catalog'}`);
      }
    } catch (err: any) {
      setDeepScanMessage(`Error: ${err.message || 'Catalog scan failed'}`);
    } finally {
      setIsDeepScanning(false);
      setTimeout(() => setDeepScanMessage(null), 6000);
    }
  };

  // Launch Focus Rating Deck for a whole album
  const handleStartAlbumRating = (albumName: string, tracksToRate: TrackItem[]) => {
    setRatingDeckTitle(`Rating Album: ${albumName} (${selectedArtist})`);
    setRatingDeckTracks(tracksToRate);
    setIsRatingDeckOpen(true);
  };

  // Launch Focus Rating Deck for the entire artist's discography
  const handleStartDiscographyRating = () => {
    if (!selectedArtist || artistTracks.length === 0) return;
    setRatingDeckTitle(`Rating Complete Discography: ${selectedArtist}`);
    setRatingDeckTracks(artistTracks);
    setIsRatingDeckOpen(true);
  };

  const handleToggleTrackArtist = async (e: React.MouseEvent, artistObj: ArtistSummary) => {
    e.stopPropagation();
    try {
      await window.ipcRenderer.invoke('toggle-tracked-artist', {
        artistName: artistObj.artist,
        imageUrl: artistObj.image_url,
      });
      loadArtists();
    } catch (err) {
      console.error('Failed to toggle tracked artist:', err);
    }
  };

  // Filter artists for the left directory column
  const filteredArtists = useMemo(() => {
    let list = artists;
    if (directoryFilter === 'starred') {
      list = list.filter((a) => a.is_tracked === 1);
    }
    if (artistSearch.trim()) {
      const term = artistSearch.toLowerCase();
      list = list.filter((a) => a.artist.toLowerCase().includes(term));
    }
    return list;
  }, [artists, artistSearch, directoryFilter]);

  // Group current artist's tracks by Album
  const groupedReleases = useMemo(() => {
    const groups: { [albumName: string]: { album: string; albumType: string; year?: number; image?: string; tracks: TrackItem[] } } = {};

    for (const track of artistTracks) {
      const type = (track.album_type || 'album').toLowerCase();
      if (releaseTypeFilter !== 'all' && type !== releaseTypeFilter) {
        continue;
      }

      const key = track.album || 'Unknown Album';
      if (!groups[key]) {
        groups[key] = {
          album: key,
          albumType: track.album_type || 'album',
          year: track.release_year,
          image: track.image_url || undefined,
          tracks: [],
        };
      }
      groups[key].tracks.push(track);
    }

    return Object.values(groups);
  }, [artistTracks, releaseTypeFilter]);

  const activeArtistObj = artists.find((a) => a.artist === selectedArtist);

  return (
    <div className="h-full flex gap-6 overflow-hidden">
      {/* Left Column: Artists Directory */}
      <div className="w-80 flex flex-col rounded-3xl bg-[#121212] border border-white/10 overflow-hidden shadow-2xl flex-shrink-0">
        {/* Search header */}
        <div className="p-4 border-b border-white/5 bg-[#171717] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-purple-400 font-mono">
              Artists Directory
            </span>
            <button
              onClick={() => setIsScanHubOpen(true)}
              className="px-2.5 py-1 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[10px] font-bold flex items-center gap-1 transition-all shadow-sm"
              title="Open Selective Catalog Scanner Hub"
            >
              <Globe size={11} />
              <span>Scan Hub</span>
            </button>
          </div>

          {/* Directory Filter Switcher: All vs Starred */}
          <div className="flex items-center p-0.5 rounded-xl bg-black/60 border border-white/10 text-xs font-semibold">
            <button
              onClick={() => setDirectoryFilter('all')}
              className={`flex-1 py-1 rounded-lg text-[10px] transition-all font-mono ${
                directoryFilter === 'all'
                  ? 'bg-purple-600 text-white font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              All ({artists.length})
            </button>
            <button
              onClick={() => setDirectoryFilter('starred')}
              className={`flex-1 py-1 rounded-lg text-[10px] transition-all font-mono flex items-center justify-center gap-1 ${
                directoryFilter === 'starred'
                  ? 'bg-amber-400 text-black font-bold'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Star size={10} className={directoryFilter === 'starred' ? 'fill-black' : 'fill-amber-400 text-amber-400'} />
              <span>Starred ({artists.filter((a) => a.is_tracked === 1).length})</span>
            </button>
          </div>

          <div className="relative">
            <input
              type="text"
              value={artistSearch}
              onChange={(e) => setArtistSearch(e.target.value)}
              placeholder="Find artist..."
              className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors"
            />
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
          </div>
        </div>

        {/* Scrollable list of artists */}
        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.03]">
          {filteredArtists.length === 0 ? (
            <div className="p-8 text-center text-gray-500 text-xs">
              No matching artists found
            </div>
          ) : (
            filteredArtists.map((a) => {
              const isSelected = a.artist === selectedArtist;
              return (
                <div
                  key={a.artist}
                  onClick={() => setSelectedArtist(a.artist)}
                  className={`p-3.5 flex items-center justify-between cursor-pointer transition-all ${
                    isSelected
                      ? 'bg-purple-600/20 border-l-4 border-purple-500'
                      : 'hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <div className="w-10 h-10 rounded-xl bg-gray-900 border border-white/10 overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {a.image_url ? (
                        <img src={a.image_url} alt={a.artist} className="w-full h-full object-cover" />
                      ) : (
                        <User size={18} className="text-gray-600" />
                      )}
                    </div>
                    <div className="truncate">
                      <p className={`text-xs font-bold truncate leading-tight ${isSelected ? 'text-white' : 'text-gray-200'}`}>
                        {a.artist}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-mono mt-0.5">
                        <span>{a.track_count} tracks</span>
                        <span>•</span>
                        <span>{a.album_count} releases</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {a.avg_rating ? (
                      <div className="flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300 text-[10px] font-bold">
                        <Star size={10} className="fill-amber-400 text-amber-400" />
                        <span>{a.avg_rating}</span>
                      </div>
                    ) : null}

                    {/* Star / Pin Artist for Custom Scans */}
                    <button
                      type="button"
                      onClick={(e) => handleToggleTrackArtist(e, a)}
                      className="p-1 rounded-lg hover:bg-white/10 text-gray-500 hover:text-amber-400 transition-colors"
                      title={a.is_tracked === 1 ? 'Starred Tracked Artist (click to unstar)' : 'Star Artist (track for custom scans)'}
                    >
                      <Star
                        size={13}
                        className={a.is_tracked === 1 ? 'fill-amber-400 text-amber-400' : 'text-gray-600'}
                      />
                    </button>

                    <ChevronRight size={14} className={isSelected ? 'text-purple-400' : 'text-gray-600'} />
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Right Column: Artist Discography, Releases & Hall of Fame */}
      <div className="flex-1 rounded-3xl bg-[#121212] border border-white/10 overflow-hidden shadow-2xl flex flex-col">
        {selectedArtist ? (
          <>
            {/* Added Notice Toast */}
            {addedNotice && (
              <div className="p-2.5 px-4 bg-purple-600/30 border-b border-purple-500/40 text-purple-200 text-xs font-semibold flex items-center gap-2 justify-center animate-in fade-in duration-200">
                <Check size={14} className="text-green-400" />
                <span>{addedNotice}</span>
              </div>
            )}

            {/* Deep Scan Banner Toast */}
            {deepScanMessage && (
              <div
                className={`p-3 px-5 border-b text-xs font-semibold flex items-center justify-between gap-3 animate-in fade-in duration-200 ${
                  isDeepScanning
                    ? 'bg-blue-600/20 border-blue-500/30 text-blue-200'
                    : 'bg-green-600/20 border-green-500/30 text-green-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  {isDeepScanning ? (
                    <Loader2 size={15} className="animate-spin text-blue-400" />
                  ) : (
                    <Globe size={15} className="text-green-400" />
                  )}
                  <span>{deepScanMessage}</span>
                </div>
                {!isDeepScanning && (
                  <button
                    onClick={() => setDeepScanMessage(null)}
                    className="text-gray-400 hover:text-white text-[11px]"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            )}

            {/* Artist Header Banner */}
            <div className="p-6 border-b border-white/10 bg-gradient-to-r from-[#1c1c1c] to-[#141414] flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-purple-600/20 border border-purple-500/30 flex items-center justify-center overflow-hidden shadow-xl flex-shrink-0">
                  {activeArtistObj?.image_url ? (
                    <img src={activeArtistObj.image_url} alt={selectedArtist} className="w-full h-full object-cover" />
                  ) : (
                    <User size={30} className="text-purple-400" />
                  )}
                </div>
                <div>
                  <h2 className="text-2xl font-black text-white tracking-tight">{selectedArtist}</h2>
                  <div className="flex items-center gap-3 text-xs text-gray-400 mt-1 font-mono">
                    <span className="text-purple-300 font-semibold">{artistTracks.length} local tracks</span>
                    <span>•</span>
                    <span>{groupedReleases.length} releases</span>
                    {activeArtistObj?.avg_rating && (
                      <>
                        <span>•</span>
                        <span className="text-amber-400 font-bold flex items-center gap-1">
                          <Star size={12} className="fill-amber-400" />
                          <span>{activeArtistObj.avg_rating} / 10 avg</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons: Rapid Rate & Complete Catalog */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* 1. Rapid Rate Discography Deck */}
                <button
                  onClick={handleStartDiscographyRating}
                  className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm"
                  title="Launch rapid-fire focus rating deck for this artist"
                >
                  <Zap size={14} className="fill-amber-400 text-amber-400" />
                  <span>Rate Discography</span>
                </button>

                {/* 2. Deep Scan Spotify Catalog */}
                <button
                  onClick={handleDeepScanArtist}
                  disabled={isDeepScanning}
                  className="px-3.5 py-2 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-xs font-bold flex items-center gap-1.5 transition-all shadow-sm disabled:opacity-50"
                  title="Query Spotify API to fetch 100% of this artist's official studio albums, singles, and tracks"
                >
                  {isDeepScanning ? (
                    <Loader2 size={14} className="animate-spin text-blue-400" />
                  ) : (
                    <Globe size={14} />
                  )}
                  <span>{isDeepScanning ? 'Scanning Spotify...' : 'Scan Complete Catalog'}</span>
                </button>

                {/* 3. View Switcher: Discography vs Hall of Fame */}
                <div className="flex items-center p-1 rounded-xl bg-black/60 border border-white/10 text-xs font-semibold">
                  <button
                    onClick={() => setViewMode('releases')}
                    className={`px-3 py-1.5 rounded-lg transition-all text-[11px] ${
                      viewMode === 'releases'
                        ? 'bg-purple-600 text-white shadow-md font-bold'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    Discography
                  </button>
                  <button
                    onClick={() => setViewMode('hall-of-fame')}
                    className={`px-3 py-1.5 rounded-lg transition-all text-[11px] flex items-center gap-1 ${
                      viewMode === 'hall-of-fame'
                        ? 'bg-amber-500 text-black shadow-md font-bold'
                        : 'text-gray-400 hover:text-white'
                    }`}
                  >
                    <Trophy size={12} className={viewMode === 'hall-of-fame' ? 'fill-black' : ''} />
                    <span>Top Ranked</span>
                  </button>
                </div>
              </div>
            </div>

            {/* View Mode 1: HALL OF FAME / TOP TIER RANKINGS */}
            {viewMode === 'hall-of-fame' ? (
              <div className="flex-1 overflow-y-auto p-6 space-y-6">
                {/* Tier & Scope Controls Bar */}
                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-400 font-mono flex items-center gap-1.5">
                      <Trophy size={14} />
                      <span>Select Ranking Tier:</span>
                    </span>

                    <div className="flex items-center gap-1">
                      {([3, 5, 10, 25, 50, 100] as const).map((tier) => (
                        <button
                          key={tier}
                          onClick={() => setHofTier(tier)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-bold font-mono transition-all ${
                            hofTier === tier
                              ? 'bg-amber-400 text-black shadow-md shadow-amber-500/20'
                              : 'bg-white/5 hover:bg-white/10 text-gray-300'
                          }`}
                        >
                          Top {tier}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {/* Scope Switcher */}
                    <div className="flex items-center p-1 rounded-xl bg-black/60 border border-white/10 text-xs font-semibold">
                      <button
                        onClick={() => setHofScope('artist')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] transition-all ${
                          hofScope === 'artist' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        {selectedArtist}
                      </button>
                      <button
                        onClick={() => setHofScope('all')}
                        className={`px-2.5 py-1 rounded-lg text-[11px] transition-all ${
                          hofScope === 'all' ? 'bg-purple-600 text-white' : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        All Artists (Global)
                      </button>
                    </div>

                    {/* Stage All to Workbench */}
                    <button
                      onClick={() => handleAddTracksToWorkbench(hofTracks.map((t) => t.id))}
                      disabled={hofTracks.length === 0}
                      className="px-3.5 py-1.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/40 text-purple-200 border border-purple-500/40 text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all disabled:opacity-40"
                    >
                      <Plus size={13} />
                      <span>Stage Top {hofTracks.length}</span>
                    </button>
                  </div>
                </div>

                {/* Ranked List */}
                {isLoadingHof ? (
                  <div className="p-16 text-center text-gray-500 text-xs">
                    <Loader2 size={24} className="animate-spin mx-auto mb-2 text-amber-400" />
                    <span>Calculating leaderboard...</span>
                  </div>
                ) : hofTracks.length === 0 ? (
                  <div className="p-16 text-center rounded-2xl bg-white/[0.01] border border-white/5 text-gray-400 text-xs space-y-3">
                    <Star size={32} className="mx-auto text-gray-600" />
                    <p className="font-semibold text-white">No rated tracks found for this tier</p>
                    <p className="text-gray-500 max-w-sm mx-auto">
                      Use the "Rate Discography" or "Rate Album" buttons to give tracks a 1 to 10 star score. They will automatically rank here!
                    </p>
                    <button
                      onClick={handleStartDiscographyRating}
                      className="btn-primary py-2 px-4 text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <Zap size={13} />
                      <span>Rate {selectedArtist} Now</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {hofTracks.map((track, idx) => {
                      const rank = idx + 1;
                      const isTop3 = rank <= 3;
                      const medal = rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;
                      return (
                        <div
                          key={`${track.id}-${rank}`}
                          onClick={() => {
                            setSelectedTrack(track);
                            setSelectedTrackId(track.id);
                          }}
                          className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between gap-4 group ${
                            isTop3
                              ? 'bg-gradient-to-r from-amber-500/10 via-purple-600/5 to-transparent border-amber-500/30 hover:border-amber-400/50'
                              : 'bg-white/[0.02] hover:bg-white/[0.05] border-white/5'
                          }`}
                        >
                          <div className="flex items-center gap-3.5 overflow-hidden flex-1">
                            <span className="font-mono text-sm font-black w-8 text-center flex-shrink-0">
                              {medal}
                            </span>

                            <div className="w-11 h-11 rounded-xl bg-gray-900 border border-white/10 overflow-hidden flex-shrink-0">
                              {track.image_url ? (
                                <img src={track.image_url} alt={track.name} className="w-full h-full object-cover" />
                              ) : (
                                <Music size={18} className="text-gray-600 m-auto mt-3" />
                              )}
                            </div>

                            <div className="truncate flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-sm text-white group-hover:text-amber-300 transition-colors truncate">
                                  {track.name}
                                </span>
                                {track.release_year && (
                                  <span className="text-[10px] text-gray-500 font-mono">
                                    ({track.release_year})
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-gray-400 truncate mt-0.5">
                                {track.artist} • <span className="text-gray-500">{track.album}</span>
                              </p>
                              {track.user_comment && (
                                <p className="text-[11px] text-amber-200/80 italic truncate mt-1">
                                  "{track.user_comment}"
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-4 flex-shrink-0">
                            {/* Score badge */}
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400/15 border border-amber-400/30 text-amber-300 font-mono font-black text-xs shadow-sm">
                              <Star size={13} className="fill-amber-400 text-amber-400" />
                              <span>{track.user_rating}/10</span>
                            </div>

                            <span className="font-mono text-xs text-gray-400 w-12 text-right">
                              {formatDuration(track.duration_ms)}
                            </span>

                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleAddTracksToWorkbench([track.id]);
                              }}
                              className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
                              title="Add to Workbench"
                            >
                              <Plus size={16} />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              /* View Mode 2: HIERARCHICAL DISCOGRAPHY VIEW */
              <>
                {/* Filter Tabs */}
                <div className="p-4 px-6 border-b border-white/5 bg-[#171717] flex items-center justify-between">
                  <div className="flex items-center p-1 rounded-xl bg-black/50 border border-white/10 text-xs font-semibold">
                    {[
                      { id: 'all', label: 'All Releases' },
                      { id: 'album', label: 'Studio Albums' },
                      { id: 'single', label: 'Singles & EPs' },
                      { id: 'compilation', label: 'Compilations' },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setReleaseTypeFilter(tab.id as any)}
                        className={`px-3 py-1.5 rounded-lg transition-all text-[11px] ${
                          releaseTypeFilter === tab.id
                            ? 'bg-purple-600 text-white shadow-md'
                            : 'text-gray-400 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <span className="text-[11px] text-gray-400 font-mono">
                    Showing {groupedReleases.length} releases ({artistTracks.length} tracks)
                  </span>
                </div>

                {/* Releases & Tracklists View */}
                <div className="flex-1 overflow-y-auto p-6 space-y-8">
                  {isLoadingTracks ? (
                    <div className="p-16 text-center text-gray-500 text-xs">
                      <Music size={32} className="mx-auto mb-3 animate-pulse text-purple-400" />
                      <span>Loading discography...</span>
                    </div>
                  ) : groupedReleases.length === 0 ? (
                    <div className="p-16 text-center text-gray-500 text-xs space-y-3">
                      <p>No releases found for this filter</p>
                      <button
                        onClick={handleDeepScanArtist}
                        className="px-4 py-2 rounded-xl bg-blue-600/20 text-blue-300 border border-blue-500/30 text-xs font-bold"
                      >
                        Scan Complete Discography from Spotify
                      </button>
                    </div>
                  ) : (
                    groupedReleases.map((release) => (
                      <div key={release.album} className="rounded-2xl bg-white/[0.02] border border-white/5 overflow-hidden">
                        {/* Release Card Header */}
                        <div className="p-4 bg-white/[0.02] border-b border-white/5 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-gray-900 overflow-hidden shadow-md border border-white/10 flex-shrink-0">
                              {release.image ? (
                                <img src={release.image} alt={release.album} className="w-full h-full object-cover" />
                              ) : (
                                <Disc size={20} className="text-gray-600 m-auto" />
                              )}
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-white leading-tight">{release.album}</h3>
                              <div className="flex items-center gap-2 text-[10px] text-gray-400 font-mono mt-0.5">
                                <span className="uppercase font-bold text-purple-400">{release.albumType}</span>
                                {release.year && (
                                  <>
                                    <span>•</span>
                                    <span>{release.year}</span>
                                  </>
                                )}
                                <span>•</span>
                                <span>{release.tracks.length} tracks</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {/* Rate Album Button */}
                            <button
                              onClick={() => handleStartAlbumRating(release.album, release.tracks)}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-semibold border border-amber-500/30 transition-all shadow-sm"
                              title="Launch 10-star rating deck for this album"
                            >
                              <Star size={12} className="fill-amber-400 text-amber-400" />
                              <span>Rate Album</span>
                            </button>

                            {/* Add Release to Workbench */}
                            <button
                              onClick={() => handleAddTracksToWorkbench(release.tracks.map((t) => t.id))}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 text-xs font-semibold border border-purple-500/30 transition-all shadow-sm"
                              title="Add this entire release to the playlist workbench"
                            >
                              <Plus size={13} />
                              <span>Add Release ({release.tracks.length})</span>
                            </button>
                          </div>
                        </div>

                        {/* Tracks list inside this release */}
                        <table className="w-full text-left text-xs">
                          <tbody className="divide-y divide-white/[0.03]">
                            {release.tracks.map((track, idx) => (
                              <tr
                                key={track.id}
                                onClick={() => {
                                  setSelectedTrack(track);
                                  setSelectedTrackId(track.id);
                                }}
                                className="hover:bg-white/[0.04] transition-colors cursor-pointer group"
                              >
                                <td className="py-2.5 px-4 w-10 text-center text-gray-500 font-mono text-[11px]">
                                  {track.track_number || idx + 1}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center gap-2">
                                    <span className="font-semibold text-white group-hover:text-green-400 transition-colors">
                                      {track.name}
                                    </span>
                                    {track.explicit ? (
                                      <span className="text-[9px] px-1 rounded bg-black/60 border border-white/10 text-gray-400 font-mono">
                                        E
                                      </span>
                                    ) : null}
                                  </div>
                                </td>

                                {/* BPM */}
                                <td className="py-2.5 px-3 whitespace-nowrap text-right">
                                  {track.tempo ? (
                                    <span className="font-mono text-[11px] font-bold text-green-400">
                                      {Math.round(track.tempo)} BPM
                                    </span>
                                  ) : (
                                    <span className="text-gray-600 text-[11px] font-mono">--</span>
                                  )}
                                </td>

                                {/* Energy Bar */}
                                <td className="py-2.5 px-3 w-28 whitespace-nowrap">
                                  {typeof track.energy === 'number' ? (
                                    <div className="flex items-center gap-1.5">
                                      <div className="w-16 bg-white/10 h-1.5 rounded-full overflow-hidden">
                                        <div
                                          className="bg-purple-500 h-full rounded-full"
                                          style={{ width: `${Math.round(track.energy * 100)}%` }}
                                        />
                                      </div>
                                      <span className="text-[10px] font-mono text-gray-400">
                                        {Math.round(track.energy * 100)}%
                                      </span>
                                    </div>
                                  ) : null}
                                </td>

                                {/* Rating (10-star scale) */}
                                <td className="py-2.5 px-3 w-28 text-center whitespace-nowrap">
                                  {track.user_rating ? (
                                    <div className="flex items-center justify-center gap-1 text-amber-400 text-xs font-bold font-mono">
                                      <Star size={12} className="fill-amber-400" />
                                      <span>{track.user_rating}/10</span>
                                    </div>
                                  ) : (
                                    <span className="text-gray-600 text-[10px]">Unrated</span>
                                  )}
                                </td>

                                {/* Duration & Add to Workbench Action */}
                                <td className="py-2.5 px-3 w-28 text-right whitespace-nowrap">
                                  <div className="flex items-center justify-end gap-2">
                                    <span className="font-mono text-gray-400 text-[11px]">
                                      {formatDuration(track.duration_ms)}
                                    </span>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleAddTracksToWorkbench([track.id]);
                                      }}
                                      className="p-1 rounded-lg text-gray-500 hover:text-purple-300 hover:bg-white/10 transition-colors opacity-40 group-hover:opacity-100"
                                      title="Add to Playlist Workbench"
                                    >
                                      <Plus size={14} />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </>
        ) : (
          <div className="p-16 text-center text-gray-500 text-sm m-auto">
            <User size={36} className="mx-auto mb-3 text-gray-600" />
            <p className="font-semibold text-gray-300">Select an artist from the directory</p>
            <p className="text-xs text-gray-500 mt-1">Browse albums, EPs, and review individual tracks</p>
          </div>
        )}
      </div>

      {/* Track Detail & Sonic Inspector Modal */}
      <TrackDetailModal
        isOpen={Boolean(selectedTrackId)}
        onClose={() => {
          setSelectedTrackId(null);
          setSelectedTrack(null);
        }}
        trackId={selectedTrackId}
        initialTrack={selectedTrack}
        onReviewSaved={() => {
          if (selectedArtist) {
            loadArtistReleases(selectedArtist);
            loadArtists();
            if (viewMode === 'hall-of-fame') loadHallOfFame();
          }
        }}
      />

      {/* Focus Rating Deck */}
      <FocusRatingDeck
        isOpen={isRatingDeckOpen}
        onClose={() => setIsRatingDeckOpen(false)}
        title={ratingDeckTitle}
        tracks={ratingDeckTracks}
        onReviewsChanged={() => {
          if (selectedArtist) {
            loadArtistReleases(selectedArtist);
            loadArtists();
            if (viewMode === 'hall-of-fame') loadHallOfFame();
          }
        }}
      />

      {/* Selective Catalog Scanner Modal */}
      <CatalogScannerModal
        isOpen={isScanHubOpen}
        onClose={() => setIsScanHubOpen(false)}
        allArtists={artists}
        onScanCompleted={() => {
          loadArtists();
          if (selectedArtist) {
            loadArtistReleases(selectedArtist);
          }
        }}
      />
    </div>
  );
};
