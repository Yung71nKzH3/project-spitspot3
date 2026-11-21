import React, { useState, useEffect } from 'react';
import { 
  X, 
  Music, 
  Star, 
  ExternalLink, 
  Copy, 
  Check, 
  Disc, 
  Zap, 
  Activity, 
  Smile, 
  Radio, 
  Clock, 
  Sparkles,
  Save,
  RefreshCw,
  AlertCircle,
  Plus
} from 'lucide-react';

interface TrackDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  trackId: string | null;
  initialTrack?: any | null;
  onReviewSaved?: () => void;
}

const PITCH_CLASSES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

function formatKey(key: number | null | undefined, mode: number | null | undefined): string {
  if (key === null || key === undefined || key < 0 || key > 11) return 'Unknown';
  const root = PITCH_CLASSES[key] || '';
  const scale = mode === 1 ? 'Major' : mode === 0 ? 'Minor' : '';
  return `${root} ${scale}`.trim();
}

function formatDuration(ms: number | null | undefined): string {
  if (!ms) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

export const TrackDetailModal: React.FC<TrackDetailModalProps> = ({
  isOpen,
  onClose,
  trackId,
  initialTrack,
  onReviewSaved,
}) => {
  const [track, setTrack] = useState<any | null>(initialTrack || null);
  const [isLoading, setIsLoading] = useState(false);
  const [isEnriching, setIsEnriching] = useState(false);
  const [enrichError, setEnrichError] = useState<string | null>(null);

  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState<string>('');
  const [isSavingReview, setIsSavingReview] = useState(false);
  const [reviewSavedSuccess, setReviewSavedSuccess] = useState(false);
  const [isCopied, setIsCopied] = useState(false);
  const [isStagedInWorkbench, setIsStagedInWorkbench] = useState(false);

  const handleAddToWorkbench = async () => {
    if (!trackId) return;
    setIsStagedInWorkbench(true);
    try {
      const active = await window.ipcRenderer.invoke('get-active-staged-playlist');
      if (active?.playlist) {
        await window.ipcRenderer.invoke('add-to-staged-playlist', {
          playlistId: active.playlist.id,
          trackIds: [trackId],
        });
        window.dispatchEvent(new Event('workbench-updated'));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(() => setIsStagedInWorkbench(false), 2000);
    }
  };

  useEffect(() => {
    if (isOpen) {
      if (initialTrack) {
        setTrack(initialTrack);
        setRating(initialTrack.user_rating || 0);
        setComment(initialTrack.user_comment || '');
      }

      if (trackId) {
        setIsLoading(true);
        setReviewSavedSuccess(false);
        setEnrichError(null);

        window.ipcRenderer
          .invoke('get-track-detail', trackId)
          .then((data: any) => {
            if (data) {
              setTrack(data);
              setRating(data.user_rating || 0);
              setComment(data.user_comment || '');
            }
          })
          .catch((err) => {
            console.error('Failed to get track detail:', err);
          })
          .finally(() => {
            setIsLoading(false);
          });
      }
    } else {
      setTrack(null);
      setIsLoading(false);
      setEnrichError(null);
    }
  }, [isOpen, trackId, initialTrack]);

  if (!isOpen || !trackId) return null;

  const handleFetchAudioFeatures = async () => {
    if (!trackId) return;
    setIsEnriching(true);
    setEnrichError(null);

    try {
      const updatedTrack = await window.ipcRenderer.invoke('fetch-single-audio-features', trackId);
      if (updatedTrack) {
        setTrack(updatedTrack);
      } else {
        setEnrichError('Spotify audio features unavailable for this item');
      }
    } catch (err: any) {
      setEnrichError(err.message || 'Failed to fetch features');
    } finally {
      setIsEnriching(false);
    }
  };

  const handleSaveReview = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!trackId) return;

    setIsSavingReview(true);
    try {
      await window.ipcRenderer.invoke('save-track-review', {
        trackId,
        rating,
        comment: comment.trim(),
      });
      setReviewSavedSuccess(true);
      if (onReviewSaved) onReviewSaved();
      setTimeout(() => setReviewSavedSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to save review:', err);
    } finally {
      setIsSavingReview(false);
    }
  };

  const handleCopyUri = () => {
    if (track?.uri) {
      navigator.clipboard.writeText(track.uri);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    }
  };

  const handleOpenSpotify = () => {
    if (track?.id) {
      window.open(`https://open.spotify.com/track/${track.id}`, '_blank');
    }
  };

  const hasAudioFeatures = track && (track.tempo !== null && track.tempo !== undefined);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl rounded-3xl border border-white/10 bg-[#141414] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-[#1a1a1a]">
          <div className="flex items-center gap-2">
            <span className="text-xs uppercase tracking-widest text-purple-400 font-bold font-mono">
              Track Inspector
            </span>
            {track?.album_type && (
              <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-white/10 text-gray-300">
                {track.album_type}
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="rounded-xl p-1.5 text-gray-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        {isLoading && !track ? (
          <div className="p-16 text-center text-gray-400 text-sm">
            <Music size={32} className="mx-auto mb-3 animate-bounce text-green-400" />
            <span>Loading sonic profile...</span>
          </div>
        ) : !track ? (
          <div className="p-16 text-center text-gray-400 text-sm space-y-2">
            <AlertCircle size={32} className="mx-auto text-amber-400" />
            <p className="font-semibold text-white">Track could not be loaded</p>
            <p className="text-xs text-gray-500">Please make sure the song exists in your SQLite database.</p>
          </div>
        ) : (
          <div className="p-6 overflow-y-auto space-y-6">
            {/* Hero Track Card */}
            <div className="flex flex-col sm:flex-row gap-5 items-start sm:items-center p-4 rounded-2xl bg-white/[0.03] border border-white/5">
              <div className="w-28 h-28 rounded-2xl overflow-hidden shadow-2xl flex-shrink-0 bg-gray-900 border border-white/10 relative group">
                {track.image_url ? (
                  <img src={track.image_url} alt={track.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-gray-600">
                    <Music size={36} />
                  </div>
                )}
                {track.explicit ? (
                  <span className="absolute bottom-1.5 left-1.5 bg-black/80 text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                    E
                  </span>
                ) : null}
              </div>

              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-black text-white truncate leading-tight">{track.name}</h2>
                <p className="text-sm font-semibold text-gray-300 mt-0.5">{track.artist}</p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-400 mt-2 font-mono">
                  <span className="truncate max-w-[200px] text-gray-300">{track.album}</span>
                  {track.release_year && (
                    <>
                      <span>•</span>
                      <span>{track.release_year}</span>
                    </>
                  )}
                  <span>•</span>
                  <span>{formatDuration(track.duration_ms)}</span>
                  {track.popularity !== null && track.popularity !== undefined && (
                    <>
                      <span>•</span>
                      <span className="text-purple-400 font-bold">{track.popularity}% pop</span>
                    </>
                  )}
                </div>

                <div className="flex gap-2 mt-3.5">
                  <button
                    onClick={handleOpenSpotify}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-green-500/20 hover:bg-green-500/30 text-green-400 text-xs font-semibold border border-green-500/30 transition-colors"
                  >
                    <ExternalLink size={13} />
                    <span>Open in Spotify</span>
                  </button>
                  <button
                    onClick={handleCopyUri}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 text-xs font-semibold border border-white/5 transition-colors"
                  >
                    {isCopied ? <Check size={13} className="text-green-400" /> : <Copy size={13} />}
                    <span>{isCopied ? 'URI Copied' : 'Copy URI'}</span>
                  </button>
                  <button
                    onClick={handleAddToWorkbench}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 text-xs font-semibold border border-purple-500/30 transition-colors"
                  >
                    {isStagedInWorkbench ? <Check size={13} className="text-green-400" /> : <Plus size={13} />}
                    <span>{isStagedInWorkbench ? 'Staged in Workbench!' : 'Add to Workbench'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Audio Profile & Features Grid */}
            <div className="rounded-2xl bg-white/[0.02] border border-white/5 p-4 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-white/5">
                <span className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5 font-mono">
                  <Sparkles size={14} />
                  <span>Sonic Intelligence</span>
                </span>

                {!hasAudioFeatures ? (
                  <button
                    onClick={handleFetchAudioFeatures}
                    disabled={isEnriching}
                    className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 text-xs font-semibold border border-purple-500/30 transition-all disabled:opacity-50"
                  >
                    <RefreshCw size={12} className={isEnriching ? 'animate-spin' : ''} />
                    <span>{isEnriching ? 'Analyzing...' : 'Analyze Track DNA'}</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-gray-500 font-mono">Spotify Audio Engine</span>
                )}
              </div>

              {enrichError && (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-300 text-xs flex items-center gap-2">
                  <AlertCircle size={14} />
                  <span>{enrichError}</span>
                </div>
              )}

              {/* Primary Chips */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-center">
                  <div className="text-[11px] text-gray-400 font-medium">Tempo / BPM</div>
                  <div className="text-lg font-black text-green-400 font-mono mt-0.5">
                    {track.tempo ? Math.round(track.tempo) : '--'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-center">
                  <div className="text-[11px] text-gray-400 font-medium">Musical Key</div>
                  <div className="text-base font-bold text-purple-300 font-mono mt-0.5">
                    {formatKey(track.key, track.mode)}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-center">
                  <div className="text-[11px] text-gray-400 font-medium">Loudness</div>
                  <div className="text-base font-bold text-gray-200 font-mono mt-0.5">
                    {track.loudness !== null && track.loudness !== undefined ? `${track.loudness.toFixed(1)} dB` : '--'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-black/40 border border-white/5 text-center">
                  <div className="text-[11px] text-gray-400 font-medium">Global Popularity</div>
                  <div className="text-base font-bold text-pink-400 font-mono mt-0.5">
                    {track.popularity !== null && track.popularity !== undefined ? `${track.popularity}/100` : '--'}
                  </div>
                </div>
              </div>

              {/* Meters */}
              <div className="space-y-3 pt-2">
                {[
                  { label: 'Energy', val: track.energy, color: 'from-amber-500 to-red-500', icon: Zap },
                  { label: 'Danceability', val: track.danceability, color: 'from-purple-500 to-pink-500', icon: Activity },
                  { label: 'Valence (Mood)', val: track.valence, color: 'from-teal-400 to-green-500', icon: Smile },
                  { label: 'Acousticness', val: track.acousticness, color: 'from-blue-500 to-indigo-500', icon: Radio },
                  { label: 'Instrumentalness', val: track.instrumentalness, color: 'from-emerald-500 to-cyan-500', icon: Music },
                ].map(({ label, val, color, icon: Icon }) => {
                  const pct = typeof val === 'number' ? Math.round(val * 100) : null;
                  return (
                    <div key={label} className="space-y-1">
                      <div className="flex justify-between items-center text-xs">
                        <span className="flex items-center gap-1.5 text-gray-300 font-medium">
                          <Icon size={13} className="text-gray-400" />
                          <span>{label}</span>
                        </span>
                        <span className="font-mono text-gray-400 font-bold">{pct !== null ? `${pct}%` : 'N/A'}</span>
                      </div>
                      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden border border-white/5">
                        <div
                          className={`h-full rounded-full bg-gradient-to-r ${color} transition-all duration-500`}
                          style={{ width: `${pct !== null ? Math.max(3, pct) : 0}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Personal Journal & Rating */}
            <form onSubmit={handleSaveReview} className="rounded-2xl bg-white/[0.02] border border-white/5 p-4 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-white/5">
                <span className="text-xs font-bold uppercase tracking-wider text-yellow-400 flex items-center gap-1.5 font-mono">
                  <Star size={14} className="fill-yellow-400" />
                  <span>Personal Journal & Rating</span>
                </span>
                {reviewSavedSuccess && (
                  <span className="text-xs font-bold text-green-400 flex items-center gap-1">
                    <Check size={13} />
                    <span>Saved!</span>
                  </span>
                )}
              </div>

              {/* 10-Star Rating Selector */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-gray-400">Rating (1 to 10 Stars)</label>
                  {rating > 0 && (
                    <span className="text-[11px] font-bold text-amber-400 font-mono">
                      {rating} / 10 • {
                        rating === 10 ? 'Masterpiece 👑' :
                        rating >= 9 ? 'Phenomenal' :
                        rating >= 8 ? 'Great' :
                        rating >= 7 ? 'Good' :
                        rating >= 6 ? 'Decent' :
                        rating >= 5 ? 'Average' :
                        rating >= 4 ? 'Mediocre' :
                        rating >= 3 ? 'Poor' :
                        rating >= 2 ? 'Awful' : 'Unlistenable'
                      }
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(0)}
                      className="p-1 text-gray-600 hover:scale-125 transition-transform"
                      title={`${star} / 10`}
                    >
                      <Star
                        size={20}
                        className={`${
                          star <= (hoverRating || rating)
                            ? 'text-amber-400 fill-amber-400'
                            : 'text-gray-700'
                        } transition-colors`}
                      />
                    </button>
                  ))}
                  {rating > 0 && (
                    <button
                      type="button"
                      onClick={() => setRating(0)}
                      className="text-[10px] text-gray-500 hover:text-red-400 ml-2 font-mono transition-colors"
                      title="Clear rating"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Review Note */}
              <div>
                <label className="block text-xs font-semibold text-gray-400 mb-2">
                  Review & Listening Notes
                </label>
                <textarea
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="What makes this track stand out? Bassline, vocal delivery, memory..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/40 border border-white/10 focus:border-yellow-400/50 focus:outline-none text-white text-xs leading-relaxed"
                />
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isSavingReview}
                  className="px-5 py-2 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-black text-xs font-bold flex items-center gap-1.5 transition-colors shadow-lg shadow-yellow-500/10"
                >
                  <Save size={13} />
                  <span>{isSavingReview ? 'Saving...' : 'Save Review to SQLite'}</span>
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
