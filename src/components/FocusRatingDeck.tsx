import React, { useState, useEffect, useCallback } from 'react';
import { 
  X, 
  Star, 
  ChevronLeft, 
  ChevronRight, 
  Check, 
  Sparkles, 
  Music, 
  ExternalLink, 
  Flame, 
  Trophy, 
  ArrowRight,
  RotateCcw,
  Zap,
  Layers,
  HelpCircle
} from 'lucide-react';

export interface FocusDeckTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  image_url?: string | null;
  duration_ms?: number;
  release_year?: number;
  popularity?: number;
  tempo?: number;
  energy?: number;
  uri?: string;
  user_rating?: number | null;
  user_comment?: string | null;
}

interface FocusRatingDeckProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  tracks: FocusDeckTrack[];
  onReviewsChanged?: () => void;
}

const RATING_TIERS: { [score: number]: { label: string; color: string; bg: string; border: string } } = {
  1: { label: 'Unlistenable', color: 'text-red-500', bg: 'bg-red-500/10', border: 'border-red-500/30' },
  2: { label: 'Awful', color: 'text-red-400', bg: 'bg-red-500/10', border: 'border-red-500/30' },
  3: { label: 'Poor', color: 'text-orange-500', bg: 'bg-orange-500/10', border: 'border-orange-500/30' },
  4: { label: 'Mediocre', color: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30' },
  5: { label: 'Average', color: 'text-yellow-500', bg: 'bg-yellow-500/10', border: 'border-yellow-500/30' },
  6: { label: 'Decent', color: 'text-yellow-400', bg: 'bg-yellow-400/10', border: 'border-yellow-400/30' },
  7: { label: 'Good', color: 'text-lime-400', bg: 'bg-lime-500/10', border: 'border-lime-500/30' },
  8: { label: 'Great', color: 'text-green-400', bg: 'bg-green-500/10', border: 'border-green-500/30' },
  9: { label: 'Phenomenal', color: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/30' },
  10: { label: 'Masterpiece 👑', color: 'text-amber-300 font-black', bg: 'bg-amber-400/20', border: 'border-amber-400/50' },
};

function formatDuration(ms?: number | null): string {
  if (!ms) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

export const FocusRatingDeck: React.FC<FocusRatingDeckProps> = ({
  isOpen,
  onClose,
  title,
  tracks,
  onReviewsChanged,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [localRatings, setLocalRatings] = useState<{ [id: string]: { rating: number; comment: string } }>({});
  const [currentRating, setCurrentRating] = useState<number>(0);
  const [currentComment, setCurrentComment] = useState<string>('');
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [isCompleted, setIsCompleted] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  // Sync initial ratings from tracks props
  useEffect(() => {
    if (isOpen && tracks.length > 0) {
      const map: { [id: string]: { rating: number; comment: string } } = {};
      tracks.forEach((t) => {
        if (t.user_rating) {
          map[t.id] = {
            rating: t.user_rating,
            comment: t.user_comment || '',
          };
        }
      });
      setLocalRatings(map);
      setCurrentIndex(0);
      setIsCompleted(false);

      const first = tracks[0];
      setCurrentRating(first.user_rating || 0);
      setCurrentComment(first.user_comment || '');
    }
  }, [isOpen, tracks]);

  const currentTrack = tracks[currentIndex];

  // Whenever currentIndex changes, load its rating & comment
  useEffect(() => {
    if (currentTrack) {
      const existing = localRatings[currentTrack.id];
      if (existing) {
        setCurrentRating(existing.rating);
        setCurrentComment(existing.comment);
      } else {
        setCurrentRating(currentTrack.user_rating || 0);
        setCurrentComment(currentTrack.user_comment || '');
      }
    }
  }, [currentIndex, currentTrack]);

  // Persist current track rating to backend & memory
  const saveTrackScore = useCallback(
    async (trackId: string, rating: number, comment: string) => {
      setLocalRatings((prev) => ({
        ...prev,
        [trackId]: { rating, comment },
      }));

      try {
        await window.ipcRenderer.invoke('save-track-review', {
          trackId,
          rating,
          comment: comment.trim(),
        });
        setSavedFlash(true);
        setTimeout(() => setSavedFlash(false), 800);
        if (onReviewsChanged) onReviewsChanged();
      } catch (err) {
        console.error('Failed to save rating in focus deck:', err);
      }
    },
    [onReviewsChanged]
  );

  const handleSetRating = (score: number) => {
    if (!currentTrack) return;
    setCurrentRating(score);
    saveTrackScore(currentTrack.id, score, currentComment);

    if (autoAdvance) {
      if (currentIndex < tracks.length - 1) {
        setTimeout(() => {
          setCurrentIndex((prev) => prev + 1);
        }, 150);
      } else {
        setTimeout(() => {
          setIsCompleted(true);
        }, 200);
      }
    }
  };

  const handleNext = () => {
    if (!currentTrack) return;
    saveTrackScore(currentTrack.id, currentRating, currentComment);
    if (currentIndex < tracks.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsCompleted(true);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      if (currentTrack) {
        saveTrackScore(currentTrack.id, currentRating, currentComment);
      }
      setCurrentIndex((prev) => prev - 1);
    }
  };

  const handleSkip = () => {
    if (currentIndex < tracks.length - 1) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setIsCompleted(true);
    }
  };

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen || isCompleted) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // If typing in textarea, ignore number shortcuts
      if ((e.target as HTMLElement)?.tagName === 'TEXTAREA' || (e.target as HTMLElement)?.tagName === 'INPUT') {
        if (e.key === 'Escape') onClose();
        return;
      }

      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        handleSetRating(parseInt(e.key, 10));
      } else if (e.key === '0') {
        e.preventDefault();
        handleSetRating(10);
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault();
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isCompleted, currentIndex, currentTrack, currentRating, currentComment, autoAdvance]);

  if (!isOpen || tracks.length === 0) return null;

  const totalTracks = tracks.length;
  const reviewedCount = Object.values(localRatings).filter((r) => r.rating > 0).length;
  const progressPercent = Math.round(((currentIndex + 1) / totalTracks) * 100);

  // Summary statistics for completion screen
  const allRatedList = Object.entries(localRatings)
    .filter(([_, v]) => v.rating > 0)
    .map(([id, v]) => {
      const trk = tracks.find((t) => t.id === id);
      return { track: trk, rating: v.rating, comment: v.comment };
    })
    .sort((a, b) => b.rating - a.rating);

  const avgScore =
    allRatedList.length > 0
      ? (allRatedList.reduce((acc, curr) => acc + curr.rating, 0) / allRatedList.length).toFixed(1)
      : '0.0';

  const handleStageTopTracks = async () => {
    const topIds = allRatedList.filter((item) => item.rating >= 8).map((item) => item.track?.id).filter(Boolean) as string[];
    if (topIds.length === 0) return;
    try {
      const active = await window.ipcRenderer.invoke('get-active-staged-playlist');
      if (active?.playlist) {
        await window.ipcRenderer.invoke('add-to-staged-playlist', {
          playlistId: active.playlist.id,
          trackIds: topIds,
        });
        window.dispatchEvent(new Event('workbench-updated'));
        onClose();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl rounded-3xl bg-[#121212] border border-white/10 shadow-2xl flex flex-col overflow-hidden max-h-[92vh]">
        {/* Top Header */}
        <div className="p-4 px-6 border-b border-white/10 bg-[#181818] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
              <Star size={16} className="fill-amber-400" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-tight leading-tight">{title}</h2>
              <div className="flex items-center gap-2 text-[10px] text-gray-400 font-mono mt-0.5">
                <span>
                  Track {currentIndex + 1} of {totalTracks}
                </span>
                <span>•</span>
                <span className="text-green-400 font-semibold">{reviewedCount} rated</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Auto-Advance Toggle */}
            <label className="flex items-center gap-2 text-xs text-gray-400 cursor-pointer select-none hover:text-white transition-colors">
              <input
                type="checkbox"
                checked={autoAdvance}
                onChange={(e) => setAutoAdvance(e.target.checked)}
                className="rounded accent-purple-500 w-3.5 h-3.5"
              />
              <span className="text-[11px] font-mono">Auto-advance on click</span>
            </label>

            <button
              onClick={onClose}
              className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Top Progress Line */}
        <div className="w-full bg-white/5 h-1">
          <div
            className="h-full bg-gradient-to-r from-yellow-500 to-amber-400 transition-all duration-300"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Content Body */}
        {isCompleted ? (
          /* Session Completion Screen */
          <div className="p-8 overflow-y-auto space-y-6 text-center animate-in zoom-in-95 duration-300">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-amber-400/20 to-purple-600/20 border border-amber-400/30 flex items-center justify-center mx-auto shadow-2xl">
              <Trophy size={32} className="text-amber-400" />
            </div>

            <div>
              <h3 className="text-2xl font-black text-white">Review Session Complete!</h3>
              <p className="text-xs text-gray-400 mt-1">
                You've reviewed {reviewedCount} of {totalTracks} tracks in this collection.
              </p>
            </div>

            {/* Score Highlights */}
            <div className="grid grid-cols-3 gap-3 max-w-md mx-auto">
              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5">
                <div className="text-[10px] text-gray-400 uppercase font-mono">Average Score</div>
                <div className="text-2xl font-black text-amber-400 font-mono mt-1">{avgScore} / 10</div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5">
                <div className="text-[10px] text-gray-400 uppercase font-mono">Masterpieces (10s)</div>
                <div className="text-2xl font-black text-purple-400 font-mono mt-1">
                  {allRatedList.filter((r) => r.rating === 10).length}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/5">
                <div className="text-[10px] text-gray-400 uppercase font-mono">Top Tier (8+)</div>
                <div className="text-2xl font-black text-green-400 font-mono mt-1">
                  {allRatedList.filter((r) => r.rating >= 8).length}
                </div>
              </div>
            </div>

            {/* Top Rated Tracks List */}
            {allRatedList.length > 0 && (
              <div className="max-w-md mx-auto text-left space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-gray-400 font-mono">
                  Session Leaderboard
                </div>
                <div className="divide-y divide-white/[0.04] bg-white/[0.02] border border-white/5 rounded-2xl overflow-hidden max-h-48 overflow-y-auto">
                  {allRatedList.slice(0, 10).map((item, idx) => (
                    <div key={item.track?.id} className="p-2.5 px-3 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 truncate">
                        <span className="font-mono text-[10px] text-gray-500 w-4">{idx + 1}.</span>
                        <span className="font-semibold text-white truncate">{item.track?.name}</span>
                      </div>
                      <div className="flex items-center gap-1 font-mono font-bold text-amber-300">
                        <Star size={11} className="fill-amber-300" />
                        <span>{item.rating}/10</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Completion Actions */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                onClick={() => {
                  setIsCompleted(false);
                  setCurrentIndex(0);
                }}
                className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white text-xs font-semibold flex items-center gap-2 transition-colors"
              >
                <RotateCcw size={14} />
                <span>Review Again</span>
              </button>

              {allRatedList.some((r) => r.rating >= 8) && (
                <button
                  onClick={handleStageTopTracks}
                  className="px-4 py-2.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/50 text-purple-200 text-xs font-bold border border-purple-500/40 flex items-center gap-2 transition-all shadow-lg shadow-purple-600/10"
                >
                  <Layers size={14} />
                  <span>Stage Top Tracks (8+) in Workbench</span>
                </button>
              )}

              <button onClick={onClose} className="btn-primary py-2.5 px-6 text-xs font-bold">
                Done
              </button>
            </div>
          </div>
        ) : (
          /* Active Track Rating Deck */
          <div className="p-6 overflow-y-auto space-y-6">
            {/* Track Info Card */}
            <div className="flex gap-5 items-center">
              <div className="w-28 h-28 rounded-2xl bg-gray-900 border border-white/10 overflow-hidden shadow-2xl flex-shrink-0 relative group">
                {currentTrack.image_url ? (
                  <img src={currentTrack.image_url} alt={currentTrack.name} className="w-full h-full object-cover" />
                ) : (
                  <Music size={36} className="text-gray-600 m-auto mt-7" />
                )}
                {currentTrack.uri && (
                  <a
                    href={currentTrack.uri}
                    target="_blank"
                    rel="noreferrer"
                    className="absolute inset-0 bg-black/60 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                    title="Play on Spotify"
                  >
                    <ExternalLink size={20} className="text-green-400" />
                  </a>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-purple-400 font-mono px-2 py-0.5 rounded-full bg-purple-500/10 border border-purple-500/20">
                    Track #{currentIndex + 1}
                  </span>
                  {currentTrack.release_year && (
                    <span className="text-[11px] text-gray-500 font-mono">{currentTrack.release_year}</span>
                  )}
                  {savedFlash && (
                    <span className="text-[10px] text-green-400 font-bold font-mono animate-in fade-in flex items-center gap-1">
                      <Check size={11} /> Saved!
                    </span>
                  )}
                </div>

                <h3 className="text-xl font-black text-white truncate leading-tight">{currentTrack.name}</h3>
                <p className="text-sm font-semibold text-gray-300 truncate mt-0.5">{currentTrack.artist}</p>
                <p className="text-xs text-gray-500 truncate mt-0.5">{currentTrack.album}</p>

                <div className="flex items-center gap-3 text-xs text-gray-400 mt-2 font-mono">
                  <span>{formatDuration(currentTrack.duration_ms)}</span>
                  <span>•</span>
                  <span>Pop: {currentTrack.popularity ?? '--'}/100</span>
                  {currentTrack.tempo && (
                    <>
                      <span>•</span>
                      <span className="text-green-400 font-semibold">{Math.round(currentTrack.tempo)} BPM</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* 10-Star Rating Grid */}
            <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-gray-300 font-mono">
                    10-Star Score
                  </span>
                  {currentRating > 0 && RATING_TIERS[currentRating] && (
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${RATING_TIERS[currentRating].bg} ${RATING_TIERS[currentRating].color} ${RATING_TIERS[currentRating].border}`}
                    >
                      {currentRating}/10 • {RATING_TIERS[currentRating].label}
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-gray-500 font-mono flex items-center gap-1">
                  <span>Press keys</span>
                  <span className="px-1 py-0.5 rounded bg-white/10 text-gray-300 font-bold">1</span>
                  <span>to</span>
                  <span className="px-1 py-0.5 rounded bg-white/10 text-gray-300 font-bold">9</span>
                  <span>or</span>
                  <span className="px-1 py-0.5 rounded bg-white/10 text-gray-300 font-bold">0 (10)</span>
                </div>
              </div>

              {/* 10 Rating Buttons */}
              <div className="grid grid-cols-10 gap-1.5">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((score) => {
                  const isSelected = currentRating === score;
                  const tier = RATING_TIERS[score];
                  return (
                    <button
                      key={score}
                      type="button"
                      onClick={() => handleSetRating(score)}
                      className={`py-3 rounded-xl flex flex-col items-center justify-center gap-1 transition-all group ${
                        isSelected
                          ? `bg-amber-400 text-black shadow-lg shadow-amber-500/20 scale-105 font-black ring-2 ring-amber-300`
                          : `bg-white/[0.04] hover:bg-white/10 text-gray-300 border border-white/5 hover:border-white/20`
                      }`}
                    >
                      <span className="text-sm font-bold font-mono">{score}</span>
                      <Star
                        size={12}
                        className={
                          isSelected
                            ? 'fill-black text-black'
                            : score <= currentRating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-gray-600'
                        }
                      />
                      <span className="text-[8px] font-mono opacity-50 uppercase">
                        {score === 10 ? '0' : score}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Quick Visual Stars */}
              <div className="flex items-center justify-center gap-1 pt-1">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((s) => (
                  <Star
                    key={s}
                    size={16}
                    className={`${
                      s <= currentRating ? 'text-amber-400 fill-amber-400' : 'text-gray-700'
                    } transition-colors`}
                  />
                ))}
              </div>
            </div>

            {/* Review Notes Field */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-gray-400">
                  Listening Notes / Review (Optional)
                </label>
                <span className="text-[10px] text-gray-500 font-mono">
                  {currentComment.length > 0 ? `${currentComment.length} chars` : 'Empty'}
                </span>
              </div>
              <textarea
                rows={2}
                value={currentComment}
                onChange={(e) => {
                  setCurrentComment(e.target.value);
                  if (currentTrack && currentRating > 0) {
                    saveTrackScore(currentTrack.id, currentRating, e.target.value);
                  }
                }}
                placeholder="Memorable melody, bass drop, lyrics, mood..."
                className="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-gray-600 focus:outline-none focus:border-purple-500 transition-colors"
              />
            </div>

            {/* Bottom Navigation Buttons */}
            <div className="flex items-center justify-between pt-2 border-t border-white/5">
              <button
                onClick={handlePrev}
                disabled={currentIndex === 0}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 disabled:opacity-30 text-gray-300 hover:text-white text-xs font-semibold flex items-center gap-1.5 transition-colors"
              >
                <ChevronLeft size={16} />
                <span>Previous (←)</span>
              </button>

              <button
                onClick={handleSkip}
                className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white text-xs font-semibold flex items-center gap-1 transition-colors"
              >
                <span>Skip (Space)</span>
              </button>

              <button
                onClick={handleNext}
                className="btn-primary py-2 px-6 text-xs font-bold flex items-center gap-1.5"
              >
                <span>{currentIndex === tracks.length - 1 ? 'Finish' : 'Next (→)'}</span>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
