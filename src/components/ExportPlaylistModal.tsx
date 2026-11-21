import React, { useState } from 'react';
import { X, Sparkles, ExternalLink, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

interface ExportPlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  trackUris: string[];
  defaultName?: string;
}

export const ExportPlaylistModal: React.FC<ExportPlaylistModalProps> = ({
  isOpen,
  onClose,
  trackUris,
  defaultName = 'SpitSpot Master Playlist',
}) => {
  const [name, setName] = useState(defaultName);
  const [description, setDescription] = useState('Crafted with SpitSpot Pro SQL Studio');
  const [isPublic, setIsPublic] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportResult, setExportResult] = useState<{
    success: boolean;
    playlistUrl?: string;
    tracksAdded?: number;
    error?: string;
  } | null>(null);

  if (!isOpen) return null;

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsExporting(true);
    setExportResult(null);

    try {
      const res = await window.ipcRenderer.invoke('create-playlist', {
        name: name.trim() || 'SpitSpot Playlist',
        description: description.trim(),
        isPublic,
        trackUris,
      });

      setExportResult(res);
    } catch (err: any) {
      setExportResult({ success: false, error: err.message });
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenPlaylist = () => {
    if (exportResult?.playlistUrl) {
      window.open(exportResult.playlistUrl, '_blank');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#161616] p-6 shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-5">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-green-500/20 text-green-400">
              <Sparkles size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">Export to Spotify</h2>
              <p className="text-xs text-gray-400">Create a real Spotify Master Playlist</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {exportResult?.success ? (
          <div className="py-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-green-500/20 text-green-400 flex items-center justify-center mx-auto border border-green-500/30">
              <CheckCircle2 size={32} />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">Playlist Created!</h3>
              <p className="text-xs text-gray-400 mt-1">
                Successfully added <span className="text-green-400 font-bold">{exportResult.tracksAdded}</span> tracks to your Spotify account.
              </p>
            </div>

            <div className="flex gap-3 justify-center pt-2">
              <button
                onClick={handleOpenPlaylist}
                className="btn-primary py-2.5 px-5 text-xs font-bold flex items-center gap-2"
              >
                <span>Open in Spotify</span>
                <ExternalLink size={14} />
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors"
              >
                Done
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleExport} className="space-y-4">
            {exportResult?.error && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-center gap-2">
                <AlertCircle size={15} />
                <span>{exportResult.error}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                Playlist Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. 135+ BPM Running Heat"
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 focus:border-green-500 focus:outline-none text-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                Description
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Description for your Spotify playlist..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 focus:border-green-500 focus:outline-none text-white text-xs resize-none"
              />
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/5">
              <div>
                <p className="text-xs font-semibold text-white">Public Playlist</p>
                <p className="text-[11px] text-gray-400">Make visible on your public Spotify profile</p>
              </div>
              <input
                type="checkbox"
                checked={isPublic}
                onChange={(e) => setIsPublic(e.target.checked)}
                className="w-4 h-4 rounded text-green-500 focus:ring-0 cursor-pointer accent-green-500"
              />
            </div>

            <div className="pt-2 flex items-center justify-between border-t border-white/10">
              <span className="text-xs font-mono text-green-400 font-semibold">
                {trackUris.length} tracks selected
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl text-xs text-gray-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isExporting || trackUris.length === 0}
                  className="btn-primary py-2 px-5 text-xs font-bold flex items-center gap-2"
                >
                  {isExporting ? (
                    <>
                      <Loader2 size={14} className="animate-spin" />
                      <span>Creating...</span>
                    </>
                  ) : (
                    <span>Create Playlist</span>
                  )}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
