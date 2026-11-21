import React from 'react';
import { Loader2, Music, Waves, Disc, CheckCircle2 } from 'lucide-react';

export interface SyncProgressData {
  stage: 'tracks' | 'audio-features' | 'playlists' | 'done';
  message: string;
  current: number;
  total: number;
  percent: number;
}

interface SyncProgressBannerProps {
  progress: SyncProgressData | null;
  onDismiss?: () => void;
}

export const SyncProgressBanner: React.FC<SyncProgressBannerProps> = ({ progress, onDismiss }) => {
  if (!progress) return null;

  const getStageIcon = () => {
    switch (progress.stage) {
      case 'tracks':
        return <Music size={16} className="text-green-400 animate-pulse" />;
      case 'audio-features':
        return <Waves size={16} className="text-purple-400 animate-pulse" />;
      case 'playlists':
        return <Disc size={16} className="text-blue-400 animate-pulse" />;
      case 'done':
        return <CheckCircle2 size={16} className="text-green-400" />;
      default:
        return <Loader2 size={16} className="animate-spin text-green-400" />;
    }
  };

  const isDone = progress.stage === 'done';

  return (
    <div className="mb-6 rounded-2xl bg-black/60 border border-white/10 p-4 shadow-xl backdrop-blur-md">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2.5">
          {getStageIcon()}
          <span className="text-xs font-semibold text-white">{progress.message}</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-mono font-bold text-gray-400">
            {progress.percent}%
          </span>
          {isDone && onDismiss && (
            <button
              onClick={onDismiss}
              className="text-[11px] px-2 py-0.5 rounded bg-white/10 hover:bg-white/15 text-gray-300 transition-colors"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      <div className="w-full bg-white/5 h-2 rounded-full overflow-hidden border border-white/5">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isDone
              ? 'bg-green-500'
              : progress.stage === 'audio-features'
              ? 'bg-gradient-to-r from-purple-500 to-pink-500'
              : 'bg-gradient-to-r from-green-500 to-emerald-400'
          }`}
          style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
        />
      </div>
    </div>
  );
};
