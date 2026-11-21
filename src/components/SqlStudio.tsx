import React, { useState, useEffect } from 'react';
import { 
  Play, 
  Sparkles, 
  Database, 
  BookmarkPlus, 
  Clock, 
  AlertCircle, 
  ChevronDown, 
  Check, 
  Copy, 
  Layers, 
  SlidersHorizontal,
  Code2,
  Plus
} from 'lucide-react';
import { ExportPlaylistModal } from './ExportPlaylistModal';
import { TrackDetailModal } from './TrackDetailModal';
import { VisualQueryBuilder } from './VisualQueryBuilder';

interface Recipe {
  id: number;
  name: string;
  description: string;
  query: string;
  is_preset: number;
}

export const SqlStudio: React.FC = () => {
  const [mode, setMode] = useState<'visual' | 'sql'>('visual');
  const [query, setQuery] = useState(`SELECT name, artist, album, ROUND(tempo, 0) as bpm, ROUND(energy * 100, 0) as energy_pct, release_year, uri
FROM tracks 
WHERE tempo >= 125 AND energy >= 0.65
ORDER BY tempo DESC 
LIMIT 50`);

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [selectedRecipeId, setSelectedRecipeId] = useState<number | string>('');
  const [isRunning, setIsRunning] = useState(false);
  const [results, setResults] = useState<any[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [rowCount, setRowCount] = useState<number | null>(null);
  const [executionTime, setExecutionTime] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [showSchema, setShowSchema] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isSavingRecipe, setIsSavingRecipe] = useState(false);
  const [newRecipeName, setNewRecipeName] = useState('');
  const [copiedCell, setCopiedCell] = useState<string | null>(null);
  const [inspectTrackId, setInspectTrackId] = useState<string | null>(null);
  const [inspectTrack, setInspectTrack] = useState<any | null>(null);
  const [isAddingToWorkbench, setIsAddingToWorkbench] = useState(false);

  const handleAddToWorkbench = async () => {
    if (results.length === 0) return;
    setIsAddingToWorkbench(true);
    try {
      const active = await window.ipcRenderer.invoke('get-active-staged-playlist');
      if (active?.playlist) {
        const trackIds = results
          .map((r) => r.id || (r.uri ? r.uri.replace('spotify:track:', '') : null))
          .filter(Boolean);
        await window.ipcRenderer.invoke('add-to-staged-playlist', {
          playlistId: active.playlist.id,
          trackIds,
        });
        window.dispatchEvent(new Event('workbench-updated'));
      }
    } catch (err) {
      console.error(err);
    } finally {
      setTimeout(() => setIsAddingToWorkbench(false), 2000);
    }
  };

  const loadRecipes = async () => {
    try {
      const data = await window.ipcRenderer.invoke('get-recipes');
      if (Array.isArray(data)) {
        setRecipes(data);
      }
    } catch (err) {
      console.error('Failed to load recipes:', err);
    }
  };

  useEffect(() => {
    loadRecipes();
    handleRunQuery();
  }, []);

  const handleRunQuery = async (customQuery?: string) => {
    const q = customQuery !== undefined ? customQuery : query;
    setIsRunning(true);
    setErrorMessage(null);

    try {
      const res = await window.ipcRenderer.invoke('run-query', q);
      if (res.success) {
        setResults(res.data || []);
        setColumns(res.columns || []);
        setRowCount(res.rowCount ?? 0);
        setExecutionTime(res.executionTimeMs ?? 0);
      } else {
        setErrorMessage(res.error || 'SQL Execution error');
        setResults([]);
        setColumns([]);
        setRowCount(null);
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Execution failed');
      setResults([]);
    } finally {
      setIsRunning(false);
    }
  };

  const handleSelectRecipe = (recipeId: string) => {
    setSelectedRecipeId(recipeId);
    const found = recipes.find((r) => r.id.toString() === recipeId);
    if (found) {
      setQuery(found.query);
      handleRunQuery(found.query);
    }
  };

  const handleSaveRecipe = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRecipeName.trim()) return;

    try {
      await window.ipcRenderer.invoke('save-recipe', {
        name: newRecipeName.trim(),
        description: 'Custom recipe saved from SQL Studio',
        query,
      });
      setIsSavingRecipe(false);
      setNewRecipeName('');
      await loadRecipes();
    } catch (err) {
      console.error('Failed to save recipe:', err);
    }
  };

  const extractTrackUris = (): string[] => {
    if (!results || results.length === 0) return [];
    const uris: string[] = [];
    for (const row of results) {
      if (row.uri && typeof row.uri === 'string' && row.uri.startsWith('spotify:track:')) {
        uris.push(row.uri);
      } else if (row.id && typeof row.id === 'string' && row.id.length === 22) {
        uris.push(`spotify:track:${row.id}`);
      }
    }
    return uris;
  };

  const trackUris = extractTrackUris();

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleRunQuery();
    }
  };

  const copyToClipboard = (text: string, cellKey: string) => {
    navigator.clipboard.writeText(text);
    setCopiedCell(cellKey);
    setTimeout(() => setCopiedCell(null), 1500);
  };

  const renderModeSwitcher = () => (
    <div className="flex items-center justify-between pb-2 border-b border-white/5 flex-shrink-0">
      <div className="flex items-center gap-2">
        <button
          onClick={() => setMode('visual')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            mode === 'visual'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
              : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10'
          }`}
        >
          <SlidersHorizontal size={14} className="text-purple-300" />
          <span>Visual Blocks (No-Code)</span>
        </button>

        <button
          onClick={() => setMode('sql')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all ${
            mode === 'sql'
              ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/20'
              : 'bg-white/5 text-gray-400 hover:text-white hover:bg-white/10'
          }`}
        >
          <Code2 size={14} className="text-purple-300" />
          <span>Raw SQL Console</span>
        </button>
      </div>

      <div className="text-[11px] text-gray-500 font-mono hidden sm:block">
        {mode === 'visual'
          ? 'Plug & play artists, eras, popularity, format & ratings'
          : 'Write & execute arbitrary SQLite queries directly'}
      </div>
    </div>
  );

  if (mode === 'visual') {
    return (
      <div className="h-full flex flex-col gap-4 overflow-hidden">
        {renderModeSwitcher()}
        <div className="flex-1 overflow-hidden">
          <VisualQueryBuilder
            onSwitchToRawSql={(q) => {
              setQuery(q);
              setMode('sql');
              handleRunQuery(q);
            }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col gap-4 overflow-hidden">
      {renderModeSwitcher()}

      {/* Header & Preset Selector */}
      <div className="flex flex-wrap items-center justify-between gap-4 flex-shrink-0">
        <div>
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-xs uppercase tracking-widest text-purple-400 font-bold font-mono">SQL Console</span>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 font-semibold border border-purple-500/30">
              Direct SQLite Engine
            </span>
          </div>
          <h1 className="text-xl font-black tracking-tight text-white">Power Playlist Builder</h1>
        </div>

        <div className="flex items-center gap-3">
          {/* Preset Selector */}
          <div className="relative">
            <select
              value={selectedRecipeId}
              onChange={(e) => handleSelectRecipe(e.target.value)}
              className="appearance-none bg-[#1c1c1c] hover:bg-[#252525] border border-white/10 text-white text-xs font-semibold px-4 py-2.5 pr-8 rounded-xl cursor-pointer focus:outline-none focus:border-purple-500 transition-colors shadow-sm"
            >
              <option value="" disabled>
                Select Built-in Preset / Recipe...
              </option>
              {recipes.map((r) => (
                <option key={r.id} value={r.id.toString()}>
                  {r.name}
                </option>
              ))}
            </select>
            <ChevronDown size={14} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>

          {/* Schema Reference Toggle */}
          <button
            onClick={() => setShowSchema(!showSchema)}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all ${
              showSchema
                ? 'bg-purple-500/20 text-purple-300 border-purple-500/30'
                : 'bg-white/5 text-gray-400 hover:text-white border-white/10'
            }`}
          >
            <Database size={14} />
            <span>Schema</span>
          </button>

          {/* Add to Active Workbench Button */}
          <button
            onClick={handleAddToWorkbench}
            disabled={results.length === 0}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/40 text-purple-200 text-xs font-bold border border-purple-500/40 shadow-lg shadow-purple-600/10 transition-all disabled:opacity-40"
          >
            {isAddingToWorkbench ? <Check size={14} className="text-green-400" /> : <Plus size={14} />}
            <span>{isAddingToWorkbench ? 'Staged!' : `Add to Workbench (+${results.length})`}</span>
          </button>

          {/* Export to Spotify Button */}
          <button
            onClick={() => setIsExportModalOpen(true)}
            disabled={trackUris.length === 0}
            className="btn-primary py-2.5 px-4 text-xs font-bold flex items-center gap-2 shadow-lg shadow-green-500/20 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Sparkles size={14} />
            <span>Publish Now ({trackUris.length})</span>
          </button>
        </div>
      </div>

      {/* Schema Cheat Sheet Drawer */}
      {showSchema && (
        <div className="rounded-2xl bg-[#181818] border border-purple-500/30 p-4 text-xs shadow-xl animate-in fade-in duration-200 flex-shrink-0">
          <div className="flex items-center justify-between pb-2 mb-3 border-b border-white/10 font-bold text-purple-300">
            <div className="flex items-center gap-2">
              <Database size={15} />
              <span>SQLite Schema & Audio Feature Variables</span>
            </div>
            <span className="text-[11px] text-gray-400 font-normal">Click any field to insert into query</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2 font-mono text-[11px]">
            {[
              { col: 'tempo', desc: 'BPM (float)' },
              { col: 'energy', desc: '0.0 - 1.0' },
              { col: 'danceability', desc: '0.0 - 1.0' },
              { col: 'valence', desc: 'Mood (0-1)' },
              { col: 'acousticness', desc: '0.0 - 1.0' },
              { col: 'instrumentalness', desc: '0.0 - 1.0' },
              { col: 'release_year', desc: 'Year (int)' },
              { col: 'popularity', desc: '0 - 100' },
              { col: 'loudness', desc: 'dB (float)' },
              { col: 'duration_ms', desc: 'Length ms' },
              { col: 'name', desc: 'Track Title' },
              { col: 'artist', desc: 'Artist' },
            ].map(({ col, desc }) => (
              <button
                key={col}
                type="button"
                onClick={() => setQuery((prev) => `${prev} ${col}`)}
                className="p-2 rounded-lg bg-black/40 hover:bg-purple-950/40 border border-white/5 hover:border-purple-500/40 text-left transition-colors"
              >
                <div className="text-purple-300 font-bold">{col}</div>
                <div className="text-[10px] text-gray-500 font-sans">{desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* SQL Editor Area */}
      <div className="rounded-2xl bg-[#141414] border border-white/10 overflow-hidden flex flex-col shadow-2xl flex-shrink-0">
        <div className="flex items-center justify-between px-4 py-2.5 bg-[#1a1a1a] border-b border-white/5 text-xs text-gray-400">
          <div className="flex items-center gap-2 font-mono text-[11px]">
            <span className="w-2.5 h-2.5 rounded-full bg-green-500 inline-block" />
            <span className="text-gray-300 font-semibold">SQL Query Console</span>
            <span className="text-gray-500">|</span>
            <span className="text-gray-400">Press <kbd className="px-1.5 py-0.5 rounded bg-black/60 border border-white/10 text-gray-300">Ctrl+Enter</kbd> to run</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsSavingRecipe(true)}
              className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors text-[11px]"
            >
              <BookmarkPlus size={13} />
              <span>Save as Recipe</span>
            </button>
            <button
              onClick={() => handleRunQuery()}
              disabled={isRunning}
              className="btn-primary py-1.5 px-4 text-xs font-bold flex items-center gap-1.5"
            >
              <Play size={13} className="fill-black" />
              <span>{isRunning ? 'Running...' : 'Run Query'}</span>
            </button>
          </div>
        </div>

        <textarea
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          className="w-full h-32 bg-[#111111] p-4 text-xs font-mono text-purple-200 resize-y outline-none leading-relaxed selection:bg-purple-600/30"
          placeholder="SELECT uri, name, artist, tempo FROM tracks WHERE tempo >= 120 LIMIT 25"
        />

        {errorMessage && (
          <div className="p-3 bg-red-950/30 border-t border-red-500/20 text-red-400 text-xs flex items-center gap-2">
            <AlertCircle size={15} />
            <span className="font-mono">{errorMessage}</span>
          </div>
        )}

        {rowCount !== null && !errorMessage && (
          <div className="px-4 py-2 bg-[#171717] border-t border-white/5 flex items-center justify-between text-[11px] text-gray-400 font-mono">
            <span>
              Returned <strong className="text-green-400">{rowCount}</strong> {rowCount === 1 ? 'row' : 'rows'}
            </span>
            {executionTime !== null && (
              <span className="flex items-center gap-1 text-gray-500">
                <Clock size={12} />
                <span>{executionTime}ms (local SQLite)</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Save Recipe Modal */}
      {isSavingRecipe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <form onSubmit={handleSaveRecipe} className="w-full max-w-sm rounded-2xl bg-[#1c1c1c] border border-white/10 p-5 shadow-2xl space-y-4">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <BookmarkPlus size={16} className="text-purple-400" />
              <span>Save SQL Recipe</span>
            </h3>
            <input
              type="text"
              autoFocus
              required
              value={newRecipeName}
              onChange={(e) => setNewRecipeName(e.target.value)}
              placeholder="e.g. My 140 BPM Drum & Bass"
              className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 focus:border-purple-500 focus:outline-none text-white text-xs"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsSavingRecipe(false)}
                className="px-3 py-1.5 text-xs text-gray-400 hover:text-white"
              >
                Cancel
              </button>
              <button type="submit" className="btn-primary py-1.5 px-4 text-xs font-bold">
                Save Recipe
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Results Table */}
      <div className="flex-1 rounded-2xl bg-[#121212] border border-white/10 overflow-hidden flex flex-col shadow-2xl">
        <div className="flex-1 overflow-auto">
          {results.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center p-8 text-gray-500 text-xs">
              <Layers size={36} className="mb-3 text-gray-600" />
              <p className="font-semibold text-gray-400">No query results to display</p>
              <p className="text-[11px] mt-1 text-gray-600">Run a SELECT query to preview matching songs</p>
            </div>
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 bg-[#1c1c1c] border-b border-white/10 text-gray-400 font-mono text-[11px] uppercase tracking-wider z-10 shadow-sm">
                <tr>
                  <th className="py-2.5 px-3 w-12 text-center text-gray-600">#</th>
                  {columns.map((col) => (
                    <th key={col} className="py-2.5 px-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {results.map((row, idx) => {
                  const trackId = row.id || (row.uri && typeof row.uri === 'string' ? row.uri.replace('spotify:track:', '') : null);
                  return (
                    <tr 
                      key={idx} 
                      onClick={() => {
                        if (trackId) {
                          setInspectTrack(row);
                          setInspectTrackId(trackId);
                        }
                      }}
                      className="hover:bg-white/[0.04] transition-colors group cursor-pointer"
                    >
                      <td className="py-2 px-3 text-center text-gray-600 font-mono text-[10px]">
                        {idx + 1}
                      </td>
                      {columns.map((col) => {
                        const val = row[col];
                        const cellKey = `${idx}-${col}`;
                        const isCopied = copiedCell === cellKey;

                        if (col.toLowerCase() === 'bpm' || col.toLowerCase() === 'tempo') {
                          return (
                            <td key={col} className="py-2 px-3 font-mono font-bold text-green-400 whitespace-nowrap">
                              {val ? `${val} BPM` : '-'}
                            </td>
                          );
                        }

                        if (col.toLowerCase().includes('pct') || col.toLowerCase() === 'energy' || col.toLowerCase() === 'danceability') {
                          return (
                            <td key={col} className="py-2 px-3 font-mono whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 text-[10px] font-bold">
                                {typeof val === 'number' && val <= 1 ? `${Math.round(val * 100)}%` : `${val}%`}
                              </span>
                            </td>
                          );
                        }

                        if (col === 'uri') {
                          return (
                            <td key={col} className="py-2 px-3 font-mono text-[10px] text-gray-500 whitespace-nowrap">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  copyToClipboard(String(val), cellKey);
                                }}
                                className="flex items-center gap-1 hover:text-white transition-colors"
                                title="Click to copy URI"
                              >
                                {isCopied ? <Check size={11} className="text-green-400" /> : <Copy size={11} />}
                                <span>{isCopied ? 'Copied' : String(val).replace('spotify:track:', '')}</span>
                              </button>
                            </td>
                          );
                        }

                        return (
                          <td key={col} className="py-2 px-3 text-gray-300 whitespace-nowrap max-w-xs truncate">
                            {val !== null && val !== undefined ? String(val) : <span className="text-gray-600">-</span>}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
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
        defaultName={
          recipes.find((r) => r.id.toString() === selectedRecipeId)?.name || 'SpitSpot Master Playlist'
        }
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
        onReviewSaved={() => {
          handleRunQuery();
        }}
      />
    </div>
  );
};
