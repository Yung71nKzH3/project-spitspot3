import React, { useState, useEffect, useMemo } from 'react';
import { 
  Layers, 
  ChevronUp, 
  ChevronDown, 
  X, 
  Plus, 
  Trash2, 
  ArrowUp, 
  ArrowDown, 
  ExternalLink, 
  Sparkles, 
  Check, 
  Music, 
  Clock, 
  FolderSync, 
  Loader2,
  FolderPlus,
  Disc
} from 'lucide-react';

interface StagedTrack {
  id: string;
  name: string;
  artist: string;
  album: string;
  duration_ms?: number;
  uri: string;
  image_url?: string | null;
  position: number;
}

interface StagedPlaylist {
  id: number;
  name: string;
  description?: string;
  spotify_id?: string | null;
}

interface PlaylistWorkbenchProps {
  onTracksChanged?: () => void;
  isOpen: boolean;
  onToggleOpen: () => void;
}

export const PlaylistWorkbench: React.FC<PlaylistWorkbenchProps> = ({ isOpen, onToggleOpen }) => {
  const [activePlaylist, setActivePlaylist] = useState<StagedPlaylist | null>(null);
  const [stagedTracks, setStagedTracks] = useState<StagedTrack[]>([]);
  const [allDrafts, setAllDrafts] = useState<any[]>([]);
  const [existingSpotifyPlaylists, setExistingSpotifyPlaylists] = useState<any[]>([]);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [descInput, setDescInput] = useState('');

  const [isPublishing, setIsPublishing] = useState(false);
  const [publishResult, setPublishResult] = useState<{
    success: boolean;
    playlistUrl?: string;
    tracksCount?: number;
    error?: string;
  } | null>(null);

  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [newDraftName, setNewDraftName] = useState('');
  const [isImporting, setIsImporting] = useState(false);

  const loadWorkbench = async () => {
    try {
      const data = await window.ipcRenderer.invoke('get-active-staged-playlist');
      if (data?.playlist) {
        setActivePlaylist(data.playlist);
        setTitleInput(data.playlist.name);
        setDescInput(data.playlist.description || '');
        setStagedTracks(data.tracks || []);
      }
      const drafts = await window.ipcRenderer.invoke('get-all-staged-playlists');
      setAllDrafts(drafts || []);
      const spotifyPlaylists = await window.ipcRenderer.invoke('get-playlists');
      setExistingSpotifyPlaylists(spotifyPlaylists || []);
    } catch (err) {
      console.error('Failed to load workbench:', err);
    }
  };

  useEffect(() => {
    loadWorkbench();

    const onStorageUpdate = () => loadWorkbench();
    window.addEventListener('workbench-updated', onStorageUpdate);
    return () => window.removeEventListener('workbench-updated', onStorageUpdate);
  }, []);

  const totalDurationMs = useMemo(() => {
    return stagedTracks.reduce((acc, t) => acc + (t.duration_ms || 0), 0);
  }, [stagedTracks]);

  const formatTotalTime = (ms: number) => {
    const totalMinutes = Math.floor(ms / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes} min`;
  };

  const formatTrackDuration = (ms?: number | null) => {
    if (!ms) return '0:00';
    const totalSeconds = Math.floor(ms / 1000);
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSaveDetails = async () => {
    if (!activePlaylist) return;
    await window.ipcRenderer.invoke('update-staged-playlist-details', {
      id: activePlaylist.id,
      name: titleInput.trim() || 'Master Playlist',
      description: descInput.trim(),
    });
    setIsEditingTitle(false);
    loadWorkbench();
  };

  const handleRemoveTrack = async (trackId: string) => {
    if (!activePlaylist) return;
    const res = await window.ipcRenderer.invoke('remove-from-staged-playlist', {
      playlistId: activePlaylist.id,
      trackId,
    });
    setStagedTracks(res.tracks || []);
  };

  const handleClearAll = async () => {
    if (!activePlaylist) return;
    if (window.confirm('Clear all staged songs from this workbench draft?')) {
      const res = await window.ipcRenderer.invoke('clear-staged-playlist', activePlaylist.id);
      setStagedTracks(res.tracks || []);
    }
  };

  const handleMove = async (index: number, direction: 'up' | 'down') => {
    if (!activePlaylist) return;
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= stagedTracks.length) return;

    const newOrder = [...stagedTracks];
    const [moved] = newOrder.splice(index, 1);
    newOrder.splice(targetIndex, 0, moved);

    setStagedTracks(newOrder);
    await window.ipcRenderer.invoke('reorder-staged-playlist', {
      playlistId: activePlaylist.id,
      orderedTrackIds: newOrder.map((t) => t.id),
    });
  };

  const handlePublish = async (asNew = false) => {
    if (!activePlaylist || stagedTracks.length === 0) return;
    setIsPublishing(true);
    setPublishResult(null);

    try {
      const res = await window.ipcRenderer.invoke('publish-staged-playlist', {
        playlistId: activePlaylist.id,
        options: {
          isPublic: false,
          newPlaylistName: asNew ? `${activePlaylist.name} (Copy)` : undefined,
        },
      });
      setPublishResult(res);
      loadWorkbench();
    } catch (err: any) {
      setPublishResult({ success: false, error: err.message });
    } finally {
      setIsPublishing(false);
    }
  };

  const handleCreateNewDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDraftName.trim()) return;
    await window.ipcRenderer.invoke('create-staged-playlist', {
      name: newDraftName.trim(),
      description: 'Custom workbench draft',
    });
    setNewDraftName('');
    setIsCreatingNew(false);
    loadWorkbench();
  };

  const handleLoadSpotifyPlaylist = async (spotifyId: string) => {
    setIsImporting(true);
    try {
      await window.ipcRenderer.invoke('load-spotify-playlist-into-workbench', spotifyId);
      await loadWorkbench();
    } catch (err) {
      console.error(err);
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <>
      {/* Floating Bottom Dock (Always Accessible) */}
      <div className="fixed bottom-5 right-6 z-40 flex items-center gap-3">
        <div 
          onClick={onToggleOpen}
          className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#1c1c1c]/90 hover:bg-[#252525] border border-purple-500/40 text-white shadow-2xl backdrop-blur-md cursor-pointer transition-all hover:scale-105 group"
        >
          <div className="w-8 h-8 rounded-xl bg-purple-600/30 flex items-center justify-center text-purple-300 font-bold">
            <Layers size={17} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-black tracking-tight text-white">
                {activePlaylist?.name || 'Playlist Workbench'}
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-mono font-bold">
                {stagedTracks.length} songs
              </span>
            </div>
            <p className="text-[10px] text-gray-400 font-mono">
              {formatTotalTime(totalDurationMs)} staged • Click to review & publish
            </p>
          </div>
          <div className="p-1 rounded-lg bg-white/5 text-gray-400 group-hover:text-white ml-2">
            {isOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
          </div>
        </div>
      </div>

      {/* Expanded Workbench Drawer */}
      {isOpen && (
        <div className="fixed inset-y-0 right-0 z-50 w-full max-w-lg bg-[#141414] border-l border-white/10 shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
          {/* Header */}
          <div className="p-5 border-b border-white/10 bg-[#1a1a1a] flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-widest text-purple-400 font-bold font-mono">
                  Playlist Workbench
                </span>
                {activePlaylist?.spotify_id && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-green-500/20 text-green-400 font-mono font-bold border border-green-500/30">
                    Linked to Spotify
                  </span>
                )}
              </div>
              <button
                onClick={onToggleOpen}
                className="p-1.5 rounded-xl text-gray-400 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X size={18} />
              </button>
            </div>

            {/* Editable Title & Draft Switcher */}
            {isEditingTitle ? (
              <div className="space-y-2 pt-1">
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-black/60 border border-purple-500 text-sm font-bold text-white focus:outline-none"
                  placeholder="Draft Name"
                />
                <input
                  type="text"
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-xs text-gray-300 focus:outline-none"
                  placeholder="Playlist Description"
                />
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    onClick={() => setIsEditingTitle(false)}
                    className="px-2.5 py-1 text-xs text-gray-400 hover:text-white"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleSaveDetails}
                    className="btn-primary py-1 px-3 text-xs font-bold"
                  >
                    Save
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between">
                <div>
                  <h2 
                    onClick={() => setIsEditingTitle(true)}
                    className="text-lg font-black text-white hover:text-purple-300 cursor-pointer flex items-center gap-2 group"
                    title="Click to rename"
                  >
                    <span>{activePlaylist?.name}</span>
                    <span className="text-[11px] text-gray-500 group-hover:text-purple-400 font-sans font-normal">(edit)</span>
                  </h2>
                  <p className="text-xs text-gray-400 mt-0.5">{activePlaylist?.description || 'No description'}</p>
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => setIsCreatingNew(true)}
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white text-xs flex items-center gap-1 transition-colors"
                    title="New Draft Workbench"
                  >
                    <FolderPlus size={15} />
                  </button>
                </div>
              </div>
            )}

            {/* Draft Switcher & Import from Spotify dropdown */}
            <div className="flex gap-2 pt-1 text-xs">
              <select
                value={activePlaylist?.id}
                onChange={(e) => {
                  window.ipcRenderer
                    .invoke('set-active-staged-playlist', Number(e.target.value))
                    .then(loadWorkbench);
                }}
                className="flex-1 bg-black/50 border border-white/10 text-gray-300 rounded-xl p-1.5 text-xs font-semibold focus:outline-none focus:border-purple-500"
              >
                {allDrafts.map((d) => (
                  <option key={d.id} value={d.id}>
                    Draft: {d.name} ({d.track_count} tracks)
                  </option>
                ))}
              </select>

              {existingSpotifyPlaylists.length > 0 && (
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) handleLoadSpotifyPlaylist(e.target.value);
                  }}
                  className="bg-green-950/20 border border-green-800/40 text-green-300 rounded-xl p-1.5 text-xs font-semibold focus:outline-none"
                >
                  <option value="" disabled>
                    {isImporting ? 'Importing...' : 'Load Spotify Playlist...'}
                  </option>
                  {existingSpotifyPlaylists.map((sp) => (
                    <option key={sp.id} value={sp.id}>
                      Spotify: {sp.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* New Draft Input Dialog */}
          {isCreatingNew && (
            <form onSubmit={handleCreateNewDraft} className="p-4 bg-purple-950/20 border-b border-purple-500/20 flex gap-2">
              <input
                type="text"
                autoFocus
                value={newDraftName}
                onChange={(e) => setNewDraftName(e.target.value)}
                placeholder="New Playlist Draft Name..."
                className="flex-1 px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-xs text-white focus:outline-none focus:border-purple-500"
              />
              <button type="submit" className="btn-primary py-1 px-3 text-xs font-bold">Create</button>
              <button type="button" onClick={() => setIsCreatingNew(false)} className="text-xs text-gray-400 px-2">Cancel</button>
            </form>
          )}

          {/* Staged Tracks List */}
          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            {stagedTracks.length === 0 ? (
              <div className="p-12 text-center text-gray-500 text-xs space-y-2">
                <Music size={32} className="mx-auto text-gray-600 mb-2" />
                <p className="font-semibold text-gray-300">Your workbench is empty</p>
                <p className="text-gray-500">
                  Add 50 tracks from an artist in the Journal, run queries in the SQL Studio, or click "+" on any song to stage them here!
                </p>
              </div>
            ) : (
              stagedTracks.map((track, idx) => (
                <div
                  key={`${track.id}-${idx}`}
                  className="p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.06] border border-white/5 flex items-center justify-between gap-3 group transition-colors"
                >
                  <div className="flex items-center gap-2.5 overflow-hidden flex-1">
                    <span className="font-mono text-[10px] text-gray-600 w-5 text-center flex-shrink-0">
                      {idx + 1}
                    </span>
                    <div className="w-9 h-9 rounded-lg bg-gray-900 overflow-hidden flex-shrink-0 border border-white/10">
                      {track.image_url ? (
                        <img src={track.image_url} alt={track.name} className="w-full h-full object-cover" />
                      ) : (
                        <Music size={16} className="text-gray-600 m-auto mt-2" />
                      )}
                    </div>
                    <div className="truncate">
                      <p className="text-xs font-semibold text-white truncate leading-tight">{track.name}</p>
                      <p className="text-[10px] text-gray-400 truncate mt-0.5">{track.artist}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <span className="font-mono text-[10px] text-gray-500">
                      {formatTrackDuration(track.duration_ms)}
                    </span>

                    {/* Move Up/Down */}
                    <div className="flex items-center opacity-40 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={() => handleMove(idx, 'up')}
                        disabled={idx === 0}
                        className="p-1 text-gray-400 hover:text-white disabled:opacity-20"
                        title="Move Up"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        onClick={() => handleMove(idx, 'down')}
                        disabled={idx === stagedTracks.length - 1}
                        className="p-1 text-gray-400 hover:text-white disabled:opacity-20"
                        title="Move Down"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>

                    <button
                      onClick={() => handleRemoveTrack(track.id)}
                      className="p-1 text-gray-500 hover:text-red-400 transition-colors"
                      title="Remove from playlist"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Footer Action Bar */}
          <div className="p-4 border-t border-white/10 bg-[#171717] space-y-3">
            {publishResult && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center justify-between ${
                  publishResult.success
                    ? 'bg-green-500/20 text-green-300 border border-green-500/30'
                    : 'bg-red-500/20 text-red-300 border border-red-500/30'
                }`}
              >
                <span>
                  {publishResult.success
                    ? `Published ${publishResult.tracksCount} tracks to Spotify!`
                    : `Error: ${publishResult.error}`}
                </span>
                {publishResult.playlistUrl && (
                  <button
                    onClick={() => window.open(publishResult.playlistUrl, '_blank')}
                    className="flex items-center gap-1 font-bold underline"
                  >
                    <span>Open</span>
                    <ExternalLink size={12} />
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-between text-xs text-gray-400 font-mono">
              <span>{stagedTracks.length} tracks selected</span>
              <span>{formatTotalTime(totalDurationMs)}</span>
            </div>

            <div className="flex gap-2">
              <button
                onClick={handleClearAll}
                disabled={stagedTracks.length === 0}
                className="px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-gray-400 hover:text-red-400 text-xs font-semibold transition-colors disabled:opacity-30"
                title="Clear all tracks"
              >
                <Trash2 size={15} />
              </button>

              <button
                onClick={() => handlePublish(false)}
                disabled={isPublishing || stagedTracks.length === 0}
                className="flex-1 btn-primary py-2.5 text-xs font-bold flex items-center justify-center gap-2 shadow-lg shadow-green-500/20 disabled:opacity-40"
              >
                {isPublishing ? (
                  <>
                    <Loader2 size={14} className="animate-spin" />
                    <span>Publishing to Spotify...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={14} />
                    <span>
                      {activePlaylist?.spotify_id ? 'Update Existing Spotify Playlist' : 'Publish to Spotify'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
