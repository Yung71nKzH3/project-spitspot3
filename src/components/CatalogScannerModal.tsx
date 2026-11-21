import React, { useState, useEffect } from 'react';
import { 
  X, 
  Search, 
  Globe, 
  Check, 
  Loader2, 
  Sparkles, 
  User, 
  Plus, 
  Star, 
  RefreshCw,
  AlertCircle,
  Layers,
  CheckCircle2,
  Filter
} from 'lucide-react';

interface TrackedArtist {
  artist: string;
  spotify_id?: string | null;
  image_url?: string | null;
  last_scanned_at?: string | null;
  track_count: number;
  album_count: number;
}

interface CatalogScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  allArtists: Array<{ artist: string; track_count: number; image_url?: string | null; is_tracked?: number; last_scanned_at?: string | null }>;
  onScanCompleted?: () => void;
}

export const CatalogScannerModal: React.FC<CatalogScannerModalProps> = ({
  isOpen,
  onClose,
  allArtists,
  onScanCompleted,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedArtists, setSelectedArtists] = useState<Set<string>>(new Set());
  const [filterMode, setFilterMode] = useState<'starred' | 'all'>('starred');
  
  // Custom manual artist input
  const [customArtistName, setCustomArtistName] = useState('');

  // Scanning State
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ current: number; total: number; message: string; percent: number } | null>(null);
  const [scanSummary, setScanSummary] = useState<{ totalNew: number; count: number } | null>(null);

  // Initialize selected set with starred artists on modal open
  useEffect(() => {
    if (isOpen) {
      const starred = allArtists.filter((a) => a.is_tracked === 1).map((a) => a.artist);
      setSelectedArtists(new Set(starred.length > 0 ? starred : allArtists.slice(0, 5).map((a) => a.artist)));
      setScanSummary(null);
      setScanProgress(null);
    }
  }, [isOpen, allArtists]);

  // Listen for sync-progress events from backend
  useEffect(() => {
    const onProgress = (_: any, data: any) => {
      if (isScanning && data) {
        setScanProgress({
          current: data.current || 0,
          total: data.total || 0,
          message: data.message || 'Scanning artist catalog...',
          percent: data.percent || 0,
        });
      }
    };

    window.ipcRenderer.on('sync-progress', onProgress);
    return () => {
      window.ipcRenderer.off('sync-progress', onProgress);
    };
  }, [isScanning]);

  if (!isOpen) return null;

  const toggleArtist = (name: string) => {
    setSelectedArtists((prev) => {
      const next = new Set(prev);
      if (next.has(name)) {
        next.delete(name);
      } else {
        next.add(name);
      }
      return next;
    });
  };

  const handleSelectAll = () => {
    const listToSelect = displayedArtists.map((a) => a.artist);
    setSelectedArtists(new Set(listToSelect));
  };

  const handleDeselectAll = () => {
    setSelectedArtists(new Set());
  };

  const handleAddCustomArtist = () => {
    const trimmed = customArtistName.trim();
    if (!trimmed) return;
    setSelectedArtists((prev) => new Set([...prev, trimmed]));
    setCustomArtistName('');
  };

  const handleStartSmartScan = async () => {
    const artistsToScan = Array.from(selectedArtists);
    if (artistsToScan.length === 0) return;

    setIsScanning(true);
    setScanSummary(null);

    try {
      const res = await window.ipcRenderer.invoke('scan-multiple-artists', artistsToScan);
      if (res && res.success) {
        setScanSummary({
          totalNew: res.totalNewTracks,
          count: artistsToScan.length,
        });
        if (onScanCompleted) onScanCompleted();
      }
    } catch (err) {
      console.error('Scan failed:', err);
    } finally {
      setIsScanning(false);
      setScanProgress(null);
    }
  };

  // Filter list of artists to display
  const displayedArtists = allArtists.filter((a) => {
    if (filterMode === 'starred' && a.is_tracked !== 1 && !selectedArtists.has(a.artist)) {
      return false;
    }
    if (searchQuery.trim()) {
      return a.artist.toLowerCase().includes(searchQuery.toLowerCase());
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl rounded-3xl bg-[#141414] border border-white/10 shadow-2xl flex flex-col overflow-hidden max-h-[88vh]">
        {/* Header */}
        <div className="p-5 border-b border-white/10 bg-[#1a1a1a] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 text-blue-400 flex items-center justify-center font-bold">
              <Globe size={18} />
            </div>
            <div>
              <h2 className="text-base font-black text-white tracking-tight">Smart Catalog Scanner</h2>
              <p className="text-xs text-gray-400 mt-0.5">
                Pick specifically which artists to fetch complete Spotify discographies for.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            disabled={isScanning}
            className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Live Scan Banner / Progress */}
        {isScanning && scanProgress && (
          <div className="p-4 bg-blue-950/40 border-b border-blue-500/30 space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-blue-200">
              <div className="flex items-center gap-2">
                <Loader2 size={14} className="animate-spin text-blue-400" />
                <span>{scanProgress.message}</span>
              </div>
              <span className="font-mono text-blue-300 font-bold">{scanProgress.percent}%</span>
            </div>
            <div className="w-full bg-white/10 h-1.5 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-500 rounded-full transition-all duration-300"
                style={{ width: `${Math.max(5, scanProgress.percent)}%` }}
              />
            </div>
          </div>
        )}

        {/* Scan Summary Banner */}
        {scanSummary && (
          <div className="p-4 bg-green-950/40 border-b border-green-500/30 flex items-center justify-between text-xs text-green-200 animate-in fade-in">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 size={16} className="text-green-400" />
              <span>
                Complete! Added <strong>{scanSummary.totalNew}</strong> new songs across{' '}
                <strong>{scanSummary.count}</strong> selected artists.
              </span>
            </div>
            <button
              onClick={() => setScanSummary(null)}
              className="text-[11px] text-gray-400 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Controls Bar */}
        <div className="p-4 border-b border-white/5 bg-[#171717] space-y-3">
          <div className="flex items-center justify-between gap-3">
            {/* Filter Mode */}
            <div className="flex items-center p-1 rounded-xl bg-black/60 border border-white/10 text-xs font-semibold">
              <button
                onClick={() => setFilterMode('starred')}
                className={`px-3 py-1 rounded-lg transition-all text-[11px] flex items-center gap-1.5 ${
                  filterMode === 'starred'
                    ? 'bg-amber-400 text-black font-bold shadow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                <Star size={11} className={filterMode === 'starred' ? 'fill-black' : ''} />
                <span>Tracked & Selected</span>
              </button>
              <button
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1 rounded-lg transition-all text-[11px] ${
                  filterMode === 'all'
                    ? 'bg-purple-600 text-white font-bold shadow-sm'
                    : 'text-gray-400 hover:text-white'
                }`}
              >
                All Artists ({allArtists.length})
              </button>
            </div>

            {/* Select / Deselect All */}
            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={handleSelectAll}
                className="text-gray-400 hover:text-white text-[11px] font-semibold underline decoration-white/20"
              >
                Select All
              </button>
              <span className="text-gray-600">•</span>
              <button
                onClick={handleDeselectAll}
                className="text-gray-400 hover:text-white text-[11px] font-semibold underline decoration-white/20"
              >
                Deselect All
              </button>
            </div>
          </div>

          {/* Search or Add Custom Artist */}
          <div className="flex gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search artists..."
                className="w-full pl-8 pr-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 transition-colors"
              />
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500 pointer-events-none" />
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={customArtistName}
                onChange={(e) => setCustomArtistName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddCustomArtist()}
                placeholder="Or type any artist..."
                className="w-44 px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-purple-500 transition-colors"
              />
              <button
                onClick={handleAddCustomArtist}
                disabled={!customArtistName.trim()}
                className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-xs font-semibold text-gray-300 hover:text-white border border-white/10 transition-colors flex items-center gap-1"
                title="Add to scan list"
              >
                <Plus size={14} />
              </button>
            </div>
          </div>
        </div>

        {/* Artists Selection List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-1.5 divide-y divide-white/[0.03]">
          {displayedArtists.length === 0 ? (
            <div className="p-12 text-center text-gray-500 text-xs space-y-2">
              <User size={32} className="mx-auto text-gray-600 mb-1" />
              <p className="font-semibold text-gray-300">No artists match your criteria</p>
              <p className="text-gray-500">
                Switch to "All Artists" or type any artist's name in the box above to add them to the queue!
              </p>
            </div>
          ) : (
            displayedArtists.map((a) => {
              const isChecked = selectedArtists.has(a.artist);
              return (
                <div
                  key={a.artist}
                  onClick={() => toggleArtist(a.artist)}
                  className={`p-2.5 px-3 rounded-2xl flex items-center justify-between cursor-pointer transition-all ${
                    isChecked
                      ? 'bg-blue-600/15 border border-blue-500/30'
                      : 'hover:bg-white/[0.03] border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-3 overflow-hidden">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => {}} // handled by parent onClick
                      className="rounded accent-blue-500 w-4 h-4 cursor-pointer"
                    />

                    <div className="w-9 h-9 rounded-xl bg-gray-900 border border-white/10 overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {a.image_url ? (
                        <img src={a.image_url} alt={a.artist} className="w-full h-full object-cover" />
                      ) : (
                        <User size={16} className="text-gray-600" />
                      )}
                    </div>

                    <div className="truncate">
                      <p className={`text-xs font-bold truncate leading-tight ${isChecked ? 'text-white' : 'text-gray-300'}`}>
                        {a.artist}
                      </p>
                      <div className="flex items-center gap-1.5 text-[10px] text-gray-400 font-mono mt-0.5">
                        <span className="text-gray-300 font-semibold">{a.track_count} saved songs</span>
                        {a.last_scanned_at ? (
                          <>
                            <span>•</span>
                            <span className="text-green-400">Scanned recently</span>
                          </>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {a.is_tracked === 1 && (
                      <span className="p-1 text-amber-400" title="Starred Tracked Artist">
                        <Star size={13} className="fill-amber-400" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer Bar */}
        <div className="p-4 px-6 border-t border-white/10 bg-[#1a1a1a] flex items-center justify-between">
          <div className="text-xs text-gray-400 font-mono">
            Selected for Scan:{' '}
            <span className="font-bold text-blue-300 font-mono">{selectedArtists.size} artists</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={onClose}
              disabled={isScanning}
              className="px-4 py-2 text-xs font-semibold text-gray-400 hover:text-white disabled:opacity-40"
            >
              Cancel
            </button>

            <button
              onClick={handleStartSmartScan}
              disabled={isScanning || selectedArtists.size === 0}
              className="btn-primary py-2 px-6 text-xs font-bold flex items-center gap-2 shadow-lg shadow-blue-500/20 disabled:opacity-40 disabled:cursor-not-allowed bg-blue-600 hover:bg-blue-500 text-white"
            >
              {isScanning ? (
                <>
                  <Loader2 size={14} className="animate-spin text-white" />
                  <span>Scanning Artists...</span>
                </>
              ) : (
                <>
                  <Sparkles size={14} />
                  <span>Scan Selected Artists ({selectedArtists.size})</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
