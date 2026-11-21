import React, { useState, useEffect, useMemo } from 'react';
import { 
  Sparkles, 
  Search, 
  X, 
  Plus, 
  Calendar, 
  Flame, 
  Star, 
  Disc, 
  Clock, 
  SlidersHorizontal, 
  Code2, 
  Check, 
  Layers, 
  ChevronDown, 
  Music,
  ArrowUpDown,
  Zap,
  Filter,
  Trophy
} from 'lucide-react';
import { ExportPlaylistModal } from './ExportPlaylistModal';
import { TrackDetailModal } from './TrackDetailModal';

interface ArtistItem {
  artist: string;
  track_count: number;
}

interface VisualQueryBuilderProps {
  onSwitchToRawSql?: (query: string) => void;
}

export const VisualQueryBuilder: React.FC<VisualQueryBuilderProps> = ({ onSwitchToRawSql }) => {
  // Database artists for search & autocomplete
  const [availableArtists, setAvailableArtists] = useState<ArtistItem[]>([]);
  const [artistSearchInput, setArtistSearchInput] = useState('');
  const [showArtistDropdown, setShowArtistDropdown] = useState(false);

  // Selected Filter Blocks
  const [selectedArtists, setSelectedArtists] = useState<string[]>([]);
  const [releaseTypes, setReleaseTypes] = useState<string[]>([]); // 'album', 'single', 'compilation'
  const [yearPreset, setYearPreset] = useState<string>('any'); // 'any', '90s', '2000s', '2010s', '2020s', 'custom'
  const [minYear, setMinYear] = useState<number>(1970);
  const [maxYear, setMaxYear] = useState<number>(2026);
  
  const [popularityPreset, setPopularityPreset] = useState<string>('any'); // 'any', 'gems', 'moderate', 'hits'
  const [minRating, setMinRating] = useState<number>(0); // 0 = any, 1-5
  const [onlyUnrated, setOnlyUnrated] = useState<boolean>(false);

  const [sortBy, setSortBy] = useState<string>('added_at_desc');
  const [limit, setLimit] = useState<number>(50);

  // Results State
  const [results, setResults] = useState<any[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [executionTime, setExecutionTime] = useState<number>(0);
  const [showSqlPreview, setShowSqlPreview] = useState(false);

  // Modals
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [inspectTrackId, setInspectTrackId] = useState<string | null>(null);
  const [inspectTrack, setInspectTrack] = useState<any | null>(null);
  const [isAddingToWorkbench, setIsAddingToWorkbench] = useState(false);

  const handleAddToWorkbench = async () => {
    if (results.length === 0) return;
    setIsAddingToWorkbench(true);
    try {
      const active = await window.ipcRenderer.invoke('get-active-staged-playlist');
      if (active?.playlist) {
        await window.ipcRenderer.invoke('add-to-staged-playlist', {
          playlistId: active.playlist.id,
          trackIds: results.map((r) => r.id),
        });
        window.dispatchEvent(new Event('workbench-updated'));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(() => setIsAddingToWorkbench(false), 2000);
    }
  };

  useEffect(() => {
    window.ipcRenderer.invoke('get-artists-summary').then((data: any[]) => {
      if (Array.isArray(data)) {
        setAvailableArtists(data.map((a) => ({ artist: a.artist, track_count: a.track_count })));
      }
    });
  }, []);

  // Compile Visual Blocks into raw SQL Query
  const compiledSql = useMemo(() => {
    const whereClauses: string[] = [];

    // Artists
    if (selectedArtists.length > 0) {
      const escaped = selectedArtists.map((a) => `'${a.replace(/'/g, "''")}'`).join(', ');
      whereClauses.push(`t.artist IN (${escaped})`);
    }

    // Release Type
    if (releaseTypes.length > 0) {
      const escapedTypes = releaseTypes.map((rt) => `'${rt.toLowerCase()}'`).join(', ');
      whereClauses.push(`LOWER(COALESCE(t.album_type, 'album')) IN (${escapedTypes})`);
    }

    // Years
    if (yearPreset === '90s') {
      whereClauses.push(`t.release_year >= 1990 AND t.release_year <= 1999`);
    } else if (yearPreset === '2000s') {
      whereClauses.push(`t.release_year >= 2000 AND t.release_year <= 2009`);
    } else if (yearPreset === '2010s') {
      whereClauses.push(`t.release_year >= 2010 AND t.release_year <= 2019`);
    } else if (yearPreset === '2020s') {
      whereClauses.push(`t.release_year >= 2020`);
    } else if (yearPreset === 'custom') {
      whereClauses.push(`t.release_year >= ${minYear} AND t.release_year <= ${maxYear}`);
    }

    // Popularity
    if (popularityPreset === 'gems') {
      whereClauses.push(`t.popularity <= 35`);
    } else if (popularityPreset === 'hits') {
      whereClauses.push(`t.popularity >= 65`);
    } else if (popularityPreset === 'moderate') {
      whereClauses.push(`t.popularity BETWEEN 36 AND 64`);
    }

    // Ratings
    if (onlyUnrated) {
      whereClauses.push(`r.rating IS NULL`);
    } else if (minRating > 0) {
      whereClauses.push(`r.rating >= ${minRating}`);
    }

    // Sorting
    let orderByClause = 't.added_at DESC';
    if (sortBy === 'added_at_desc') orderByClause = 't.added_at DESC';
    if (sortBy === 'release_year_desc') orderByClause = 't.release_year DESC, t.album ASC';
    if (sortBy === 'release_year_asc') orderByClause = 't.release_year ASC, t.album ASC';
    if (sortBy === 'popularity_desc') orderByClause = 't.popularity DESC';
    if (sortBy === 'popularity_asc') orderByClause = 't.popularity ASC';
    if (sortBy === 'rating_desc') orderByClause = 'COALESCE(r.rating, 0) DESC, t.name ASC';
    if (sortBy === 'name_asc') orderByClause = 't.name ASC';

    const whereStr = whereClauses.length > 0 ? `WHERE ${whereClauses.join('\n  AND ')}` : '';
    const limitStr = limit > 0 ? `LIMIT ${limit}` : '';

    return `SELECT 
  t.id, 
  t.name, 
  t.artist, 
  t.album, 
  t.release_year, 
  t.popularity, 
  t.duration_ms, 
  t.uri, 
  t.image_url,
  r.rating as user_rating
FROM tracks t
LEFT JOIN reviews r ON t.id = r.track_id
${whereStr}
ORDER BY ${orderByClause}
${limitStr};`.trim();
  }, [selectedArtists, releaseTypes, yearPreset, minYear, maxYear, popularityPreset, minRating, onlyUnrated, sortBy, limit]);

  // Execute query whenever visual blocks change
  useEffect(() => {
    let isCancelled = false;
    setIsRunning(true);

    window.ipcRenderer
      .invoke('run-query', compiledSql)
      .then((res: any) => {
        if (!isCancelled && res.success) {
          setResults(res.data || []);
          setExecutionTime(res.executionTimeMs || 0);
        }
      })
      .catch(console.error)
      .finally(() => {
        if (!isCancelled) setIsRunning(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [compiledSql]);

  const handleAddArtist = (artistName: string) => {
    if (!selectedArtists.includes(artistName)) {
      setSelectedArtists([...selectedArtists, artistName]);
    }
    setArtistSearchInput('');
    setShowArtistDropdown(false);
  };

  const handleRemoveArtist = (artistName: string) => {
    setSelectedArtists(selectedArtists.filter((a) => a !== artistName));
  };

  const toggleReleaseType = (type: string) => {
    if (releaseTypes.includes(type)) {
      setReleaseTypes(releaseTypes.filter((t) => t !== type));
    } else {
      setReleaseTypes([...releaseTypes, type]);
    }
  };

  const filteredDropdownArtists = useMemo(() => {
    if (!artistSearchInput.trim()) return availableArtists.slice(0, 10);
    const term = artistSearchInput.toLowerCase();
    return availableArtists.filter((a) => a.artist.toLowerCase().includes(term)).slice(0, 10);
  }, [availableArtists, artistSearchInput]);

  const trackUris = useMemo(() => {
    return results
      .map((r) => r.uri || (r.id ? `spotify:track:${r.id}` : null))
      .filter((u): u is string => Boolean(u && u.startsWith('spotify:track:')));
  }, [results]);

  const formatDuration = (ms?: number | null) => {
    if (!ms) return '0:00';
    const totalSeconds = Math.floor(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  return (
    <div className="h-full flex gap-6 overflow-hidden">
      {/* Left Panel: Scratch-Like Modular Blocks */}
      <div className="w-96 flex flex-col rounded-3xl bg-[#141414] border border-white/10 overflow-hidden shadow-2xl flex-shrink-0">
        <div className="p-4 border-b border-white/5 bg-[#1a1a1a] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-purple-500/20 text-purple-400">
              <SlidersHorizontal size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Visual Query Blocks</h2>
              <p className="text-[10px] text-gray-400">Plug & Play Master Playlist Generator</p>
            </div>
          </div>

          <button
            onClick={() => onSwitchToRawSql && onSwitchToRawSql(compiledSql)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-semibold border border-white/5 transition-colors"
            title="Convert to raw SQL and edit directly"
          >
            <Code2 size={13} className="text-purple-400" />
            <span>SQL Mode</span>
          </button>
        </div>

        {/* Scrollable Modular Config Blocks */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Block 1: Artists Picker */}
          <div className="rounded-2xl bg-white/[0.02] border border-white/5 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                <Music size={13} className="text-purple-400" />
                <span>Artists ({selectedArtists.length === 0 ? 'All' : selectedArtists.length})</span>
              </span>
              {selectedArtists.length > 0 && (
                <button
                  onClick={() => setSelectedArtists([])}
                  className="text-[10px] text-gray-500 hover:text-red-400 transition-colors"
                >
                  Clear all
                </button>
              )}
            </div>

            {/* Selected Artist Chips */}
            {selectedArtists.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {selectedArtists.map((artist) => (
                  <span
                    key={artist}
                    className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-purple-600/30 border border-purple-500/40 text-purple-200 text-xs font-medium"
                  >
                    <span>{artist}</span>
                    <button onClick={() => handleRemoveArtist(artist)} className="hover:text-white">
                      <X size={11} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Autocomplete Input */}
            <div className="relative">
              <input
                type="text"
                value={artistSearchInput}
                onChange={(e) => {
                  setArtistSearchInput(e.target.value);
                  setShowArtistDropdown(true);
                }}
                onFocus={() => setShowArtistDropdown(true)}
                placeholder="Type artist name to add..."
                className="w-full pl-8 pr-3 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500"
              />
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />

              {/* Dropdown */}
              {showArtistDropdown && (
                <div className="absolute left-0 right-0 top-full mt-1.5 max-h-48 overflow-y-auto rounded-xl bg-[#1c1c1c] border border-white/10 shadow-2xl z-20 divide-y divide-white/[0.04]">
                  {filteredDropdownArtists.map((a) => (
                    <div
                      key={a.artist}
                      onClick={() => handleAddArtist(a.artist)}
                      className="p-2 px-3 text-xs flex justify-between items-center hover:bg-white/10 cursor-pointer text-gray-200 hover:text-white"
                    >
                      <span className="font-semibold">{a.artist}</span>
                      <span className="text-[10px] text-gray-500 font-mono">{a.track_count} tracks</span>
                    </div>
                  ))}
                  {filteredDropdownArtists.length === 0 && (
                    <div className="p-3 text-center text-xs text-gray-500">No artists found</div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Block 2: Release Types */}
          <div className="rounded-2xl bg-white/[0.02] border border-white/5 p-3.5 space-y-2">
            <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
              <Disc size={13} className="text-green-400" />
              <span>Release Format</span>
            </span>

            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'album', label: 'Albums' },
                { id: 'single', label: 'Singles/EPs' },
                { id: 'compilation', label: 'Comps' },
              ].map((fmt) => {
                const isActive = releaseTypes.includes(fmt.id);
                return (
                  <button
                    key={fmt.id}
                    onClick={() => toggleReleaseType(fmt.id)}
                    className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition-all text-center ${
                      isActive
                        ? 'bg-green-500/20 text-green-400 border-green-500/40'
                        : 'bg-black/30 text-gray-400 border-white/5 hover:text-white'
                    }`}
                  >
                    {fmt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Block 3: Time Machine / Release Era */}
          <div className="rounded-2xl bg-white/[0.02] border border-white/5 p-3.5 space-y-2.5">
            <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
              <Calendar size={13} className="text-amber-400" />
              <span>Time Machine (Decade / Era)</span>
            </span>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'any', label: 'All Eras' },
                { id: '2020s', label: '2020s' },
                { id: '2010s', label: '2010s' },
                { id: '2000s', label: '2000s' },
                { id: '90s', label: '90s Wave' },
                { id: 'custom', label: 'Custom' },
              ].map((era) => (
                <button
                  key={era.id}
                  onClick={() => setYearPreset(era.id)}
                  className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition-all ${
                    yearPreset === era.id
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-black/30 text-gray-400 border-white/5 hover:text-white'
                  }`}
                >
                  {era.label}
                </button>
              ))}
            </div>

            {yearPreset === 'custom' && (
              <div className="flex items-center gap-2 pt-1 font-mono text-xs">
                <input
                  type="number"
                  value={minYear}
                  onChange={(e) => setMinYear(Number(e.target.value))}
                  className="w-1/2 p-2 rounded-xl bg-black/50 border border-white/10 text-center text-white"
                  placeholder="Min Year"
                />
                <span className="text-gray-500">to</span>
                <input
                  type="number"
                  value={maxYear}
                  onChange={(e) => setMaxYear(Number(e.target.value))}
                  className="w-1/2 p-2 rounded-xl bg-black/50 border border-white/10 text-center text-white"
                  placeholder="Max Year"
                />
              </div>
            )}
          </div>

          {/* Block 4: Popularity Filter */}
          <div className="rounded-2xl bg-white/[0.02] border border-white/5 p-3.5 space-y-2">
            <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
              <Flame size={13} className="text-pink-400" />
              <span>Global Popularity Index</span>
            </span>

            <div className="grid grid-cols-2 gap-2 text-xs">
              {[
                { id: 'any', label: 'Any Streaming Tier' },
                { id: 'gems', label: '💎 Hidden Gems (0-35)' },
                { id: 'moderate', label: '⚡ Mid-Tier (36-64)' },
                { id: 'hits', label: '🔥 Global Hits (65+)' },
              ].map((pop) => (
                <button
                  key={pop.id}
                  onClick={() => setPopularityPreset(pop.id)}
                  className={`py-2 px-2.5 rounded-xl font-semibold border transition-all text-left ${
                    popularityPreset === pop.id
                      ? 'bg-pink-500/20 text-pink-300 border-pink-500/40'
                      : 'bg-black/30 text-gray-400 border-white/5 hover:text-white'
                  }`}
                >
                  {pop.label}
                </button>
              ))}
            </div>
          </div>

          {/* Block 5: Personal Star Rating (10-Star Scale) */}
          <div className="rounded-2xl bg-white/[0.02] border border-white/5 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
                <Star size={13} className="text-amber-400 fill-amber-400" />
                <span>10-Star Personal Rating</span>
              </span>
              {minRating > 0 && (
                <span className="text-[10px] font-bold text-amber-300 font-mono">
                  ≥ {minRating}/10
                </span>
              )}
            </div>

            {/* Quick Rating Presets */}
            <div className="grid grid-cols-4 gap-1.5 text-xs">
              {[
                { label: '👑 10s Only', min: 10 },
                { label: '🔥 Top Tier (8+)', min: 8 },
                { label: '👍 Good (6+)', min: 6 },
                { label: 'All Rated (1+)', min: 1 },
              ].map((tier) => (
                <button
                  key={tier.min}
                  onClick={() => {
                    setMinRating(minRating === tier.min ? 0 : tier.min);
                    setOnlyUnrated(false);
                  }}
                  className={`py-1 px-1.5 rounded-lg text-[10px] font-semibold border transition-all text-center ${
                    minRating === tier.min
                      ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                      : 'bg-black/30 text-gray-400 border-white/5 hover:text-white'
                  }`}
                >
                  {tier.label}
                </button>
              ))}
            </div>

            {/* Star Buttons 1 to 10 */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex gap-1 overflow-x-auto pb-1 max-w-[240px]">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((star) => (
                  <button
                    key={star}
                    onClick={() => {
                      setMinRating(minRating === star ? 0 : star);
                      setOnlyUnrated(false);
                    }}
                    className={`w-5 h-6 rounded-md flex items-center justify-center text-[10px] font-mono font-bold border transition-all ${
                      minRating >= star
                        ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                        : 'bg-black/30 text-gray-600 border-white/5'
                    }`}
                    title={`≥ ${star} Stars`}
                  >
                    {star}
                  </button>
                ))}
              </div>

              <button
                onClick={() => {
                  setOnlyUnrated(!onlyUnrated);
                  setMinRating(0);
                }}
                className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                  onlyUnrated
                    ? 'bg-amber-400/20 text-amber-300 border-amber-400/40'
                    : 'bg-black/30 text-gray-400 border-white/5 hover:text-white'
                }`}
              >
                Unrated Queue
              </button>
            </div>
          </div>

          {/* Block 6: Sorting & Limits + Hall of Fame Tiers */}
          <div className="rounded-2xl bg-white/[0.02] border border-white/5 p-3.5 space-y-3">
            <span className="text-xs font-bold text-gray-300 flex items-center gap-1.5">
              <ArrowUpDown size={13} className="text-blue-400" />
              <span>Sort & Playlist Size</span>
            </span>

            {/* Quick Hall of Fame Tier Presets */}
            <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/20 space-y-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 font-mono flex items-center gap-1">
                <Trophy size={11} />
                <span>Hall of Fame Presets</span>
              </span>
              <div className="grid grid-cols-6 gap-1">
                {([3, 5, 10, 25, 50, 100] as const).map((tier) => (
                  <button
                    key={tier}
                    onClick={() => {
                      setLimit(tier);
                      setSortBy('rating_desc');
                      setMinRating(1);
                      setOnlyUnrated(false);
                    }}
                    className={`py-1 text-[10px] font-mono font-bold rounded-lg border transition-all ${
                      limit === tier && sortBy === 'rating_desc' && minRating >= 1
                        ? 'bg-amber-400 text-black border-amber-300 shadow-sm'
                        : 'bg-black/40 text-amber-300 border-amber-500/20 hover:bg-amber-500/20'
                    }`}
                  >
                    Top {tier}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="w-full bg-black/40 border border-white/10 text-white text-xs font-semibold p-2 rounded-xl focus:outline-none focus:border-blue-500"
              >
                <option value="rating_desc">Highest 10-Star Rating (Leaderboard)</option>
                <option value="added_at_desc">Recently Added to Library</option>
                <option value="release_year_desc">Release Year (Newest First)</option>
                <option value="release_year_asc">Release Year (Oldest First)</option>
                <option value="popularity_desc">Most Popular Globally</option>
                <option value="popularity_asc">Most Underground / Low Pop</option>
                <option value="name_asc">Alphabetical (Track Title)</option>
              </select>

              <div className="flex gap-1.5">
                {[3, 5, 10, 25, 50, 100].map((lim) => (
                  <button
                    key={lim}
                    onClick={() => setLimit(lim)}
                    className={`flex-1 py-1 rounded-xl text-xs font-mono font-bold border transition-all ${
                      limit === lim
                        ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                        : 'bg-black/30 text-gray-500 border-white/5 hover:text-white'
                    }`}
                  >
                    {lim}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right Panel: Live Matching Results */}
      <div className="flex-1 rounded-3xl bg-[#141414] border border-white/10 overflow-hidden shadow-2xl flex flex-col">
        {/* Results Header */}
        <div className="p-5 border-b border-white/10 bg-[#1a1a1a] flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-black text-white tracking-tight">Generated Master Playlist</h2>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-green-500/20 text-green-400 border border-green-500/30">
                {results.length} matches
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5 font-mono">
              Executed in {executionTime}ms from local SQLite
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowSqlPreview(!showSqlPreview)}
              className="text-xs text-gray-400 hover:text-white flex items-center gap-1 font-mono transition-colors"
            >
              <Code2 size={14} />
              <span>{showSqlPreview ? 'Hide SQL' : 'View Generated SQL'}</span>
            </button>

            {/* Add to Active Workbench Button */}
            <button
              onClick={handleAddToWorkbench}
              disabled={results.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/40 text-purple-200 text-xs font-bold border border-purple-500/40 shadow-lg shadow-purple-600/10 transition-all disabled:opacity-40"
            >
              {isAddingToWorkbench ? <Check size={14} className="text-green-400" /> : <Plus size={14} />}
              <span>{isAddingToWorkbench ? 'Staged in Workbench!' : `Add to Workbench (+${results.length})`}</span>
            </button>

            <button
              onClick={() => setIsExportModalOpen(true)}
              disabled={trackUris.length === 0}
              className="btn-primary py-2.5 px-5 text-xs font-bold flex items-center gap-2 shadow-lg shadow-green-500/20 disabled:opacity-40"
            >
              <Sparkles size={14} />
              <span>Publish Now ({trackUris.length})</span>
            </button>
          </div>
        </div>

        {/* Collapsible Under-The-Hood SQL Preview */}
        {showSqlPreview && (
          <div className="p-4 bg-black/80 border-b border-purple-500/30 font-mono text-[11px] text-purple-300 relative animate-in fade-in duration-200">
            <div className="flex justify-between items-center text-gray-400 pb-2 mb-2 border-b border-white/10">
              <span className="font-sans font-bold text-xs text-gray-300">Under the Hood: SQLite Query</span>
              <button
                onClick={() => onSwitchToRawSql && onSwitchToRawSql(compiledSql)}
                className="text-xs text-purple-400 hover:underline"
              >
                Open in Full SQL Studio &rarr;
              </button>
            </div>
            <pre className="whitespace-pre-wrap leading-relaxed">{compiledSql}</pre>
          </div>
        )}

        {/* Results List */}
        <div className="flex-1 overflow-y-auto">
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center p-8 text-gray-500 text-xs">
              <Filter size={36} className="mb-3 text-gray-600" />
              <p className="font-semibold text-gray-300">No tracks match your current filter blocks</p>
              <p className="text-[11px] mt-1 text-gray-500">Try broadening your years, popularity, or artist selections</p>
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-[#1c1c1c] border-b border-white/10 text-gray-400 font-mono text-[11px] uppercase tracking-wider z-10 shadow-sm">
                <tr>
                  <th className="py-2.5 px-3 w-12 text-center text-gray-600">#</th>
                  <th className="py-2.5 px-3">Title</th>
                  <th className="py-2.5 px-3">Artist</th>
                  <th className="py-2.5 px-3">Album</th>
                  <th className="py-2.5 px-3 text-center">Year</th>
                  <th className="py-2.5 px-3 text-center">Popularity</th>
                  <th className="py-2.5 px-3 text-center">Rating</th>
                  <th className="py-2.5 px-4 text-right">Length</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {results.map((track, idx) => (
                  <tr
                    key={track.id}
                    onClick={() => {
                      setInspectTrack(track);
                      setInspectTrackId(track.id);
                    }}
                    className="hover:bg-white/[0.04] transition-colors cursor-pointer group"
                  >
                    <td className="py-2 px-3 text-center text-gray-600 font-mono text-[10px]">
                      {idx + 1}
                    </td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-gray-900 overflow-hidden flex-shrink-0 border border-white/10">
                          {track.image_url ? (
                            <img src={track.image_url} alt={track.name} className="w-full h-full object-cover" />
                          ) : (
                            <Music size={14} className="text-gray-600 m-auto mt-2" />
                          )}
                        </div>
                        <span className="font-semibold text-white group-hover:text-green-400 transition-colors truncate max-w-xs">
                          {track.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-gray-300 truncate max-w-[150px]">{track.artist}</td>
                    <td className="py-2 px-3 text-gray-400 truncate max-w-[150px]">{track.album}</td>
                    <td className="py-2 px-3 text-center font-mono text-gray-400 text-[11px]">
                      {track.release_year || '--'}
                    </td>
                    <td className="py-2 px-3 text-center font-mono whitespace-nowrap">
                      {track.popularity !== null ? (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            track.popularity >= 65
                              ? 'bg-pink-500/20 text-pink-300'
                              : track.popularity <= 35
                              ? 'bg-cyan-500/20 text-cyan-300'
                              : 'bg-white/10 text-gray-300'
                          }`}
                        >
                          {track.popularity}% pop
                        </span>
                      ) : (
                        '--'
                      )}
                    </td>
                    <td className="py-2 px-3 text-center whitespace-nowrap">
                      {track.user_rating ? (
                        <div className="flex items-center justify-center gap-1 text-yellow-400 font-mono text-xs font-bold">
                          <Star size={11} className="fill-yellow-400" />
                          <span>{track.user_rating}</span>
                        </div>
                      ) : (
                        <span className="text-gray-600 text-[10px]">Unrated</span>
                      )}
                    </td>
                    <td className="py-2 px-4 text-right font-mono text-gray-400 text-[11px] whitespace-nowrap">
                      {formatDuration(track.duration_ms)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Export to Spotify Modal */}
      <ExportPlaylistModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        trackUris={trackUris}
        defaultName="SpitSpot Custom Master Playlist"
      />

      {/* Track Sonic Profile Modal */}
      <TrackDetailModal
        isOpen={Boolean(inspectTrackId)}
        onClose={() => {
          setInspectTrackId(null);
          setInspectTrack(null);
        }}
        trackId={inspectTrackId}
        initialTrack={inspectTrack}
      />
    </div>
  );
};
