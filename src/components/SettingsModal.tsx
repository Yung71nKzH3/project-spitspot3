import React, { useState, useEffect } from 'react';
import { X, ExternalLink, Copy, Check, Key, ShieldCheck, LogOut, User, Disc3 } from 'lucide-react';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: {
    id: string;
    displayName: string;
    email?: string;
    product?: string;
    imageUrl?: string | null;
  } | null;
  isLoggedIn: boolean;
  onLogout: () => void;
  onSettingsSaved?: () => void;
  initialClientId?: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  user,
  isLoggedIn,
  onLogout,
  onSettingsSaved,
  initialClientId = '',
}) => {
  const [clientId, setClientId] = useState(initialClientId);
  const [redirectUri, setRedirectUri] = useState('http://127.0.0.1:8888/callback');
  const [isCopied, setIsCopied] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (isOpen) {
      window.ipcRenderer.invoke('get-settings').then((settings: any) => {
        if (settings) {
          if (settings.clientId) setClientId(settings.clientId);
          if (settings.redirectUri) setRedirectUri(settings.redirectUri);
        }
      });
      setIsSaved(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCopyUri = () => {
    navigator.clipboard.writeText(redirectUri);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setIsSaving(true);
    await window.ipcRenderer.invoke('save-settings', {
      clientId: clientId.trim(),
      redirectUri: redirectUri.trim(),
    });
    setIsSaving(false);
    setIsSaved(true);
    if (onSettingsSaved) onSettingsSaved();
    setTimeout(() => setIsSaved(false), 2500);
  };

  const handleOpenDeveloperDashboard = () => {
    window.open('https://developer.spotify.com/dashboard', '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
      <div className="relative w-full max-w-xl rounded-2xl border border-white/10 bg-[#141414] shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-[#1a1a1a]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-green-500/20 text-green-400">
              <Key size={20} />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Pro Settings & API Setup</h2>
              <p className="text-xs text-gray-400">Spotify Developer App credentials & Account settings</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-gray-400 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* User Account Status */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {user?.imageUrl ? (
                  <img src={user.imageUrl} alt={user.displayName} className="w-12 h-12 rounded-full border border-green-500/50" />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center text-gray-400">
                    <User size={24} />
                  </div>
                )}
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-white text-base">{user?.displayName || 'Not Connected'}</span>
                    {isLoggedIn && (
                      <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-green-500/20 text-green-400 border border-green-500/30">
                        {user?.product || 'Active'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-400">{user?.email || (isLoggedIn ? 'Spotify Connected' : 'Login required to sync library')}</p>
                </div>
              </div>

              {isLoggedIn && (
                <button
                  onClick={onLogout}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/20 transition-colors"
                >
                  <LogOut size={14} />
                  Disconnect
                </button>
              )}
            </div>
          </div>

          {/* Spotify API Configuration Form */}
          <form onSubmit={handleSave} className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-semibold text-gray-300 uppercase tracking-wider">
                  Spotify Client ID
                </label>
                <button
                  type="button"
                  onClick={handleOpenDeveloperDashboard}
                  className="text-xs text-green-400 hover:underline flex items-center gap-1 font-medium"
                >
                  <span>Spotify Dashboard</span>
                  <ExternalLink size={12} />
                </button>
              </div>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Paste your Spotify Client ID (e.g. 4a82b9...)"
                className="w-full px-4 py-2.5 rounded-lg bg-black/40 border border-white/10 focus:border-green-500 focus:outline-none text-white text-sm font-mono placeholder-gray-600"
              />
              <p className="text-[11px] text-gray-400 mt-1">
                Found in your app settings at the Spotify Developer Dashboard.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                Redirect URI (Add this to your Spotify App)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  readOnly
                  value={redirectUri}
                  className="flex-1 px-4 py-2 rounded-lg bg-black/60 border border-white/10 text-gray-400 text-xs font-mono select-all focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleCopyUri}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors"
                >
                  {isCopied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
                  <span>{isCopied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-[11px] text-gray-400 mt-1">
                In Spotify Developer Dashboard &gt; Your App &gt; Settings &gt; Redirect URIs, click <span className="text-gray-300 font-medium">Add</span> and save this exact URL.
              </p>
            </div>

            <div className="rounded-lg bg-green-950/20 border border-green-800/30 p-3 text-xs text-green-200/80 space-y-1">
              <div className="flex items-center gap-2 font-semibold text-green-400">
                <ShieldCheck size={16} />
                <span>3-Step Quick Setup</span>
              </div>
              <ol className="list-decimal list-inside space-y-0.5 text-[11px] text-gray-300 pl-1">
                <li>Create a free app at Spotify Developer Dashboard.</li>
                <li>Add the Redirect URI above into your Spotify App's Redirect URIs.</li>
                <li>Copy the Client ID, paste it above, and hit "Save Credentials".</li>
              </ol>
            </div>

            <div className="pt-2 flex items-center justify-between">
              <div className="text-xs">
                {isSaved && (
                  <span className="text-green-400 font-semibold flex items-center gap-1">
                    <Check size={14} /> Settings saved successfully!
                  </span>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-gray-400 hover:text-white transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary py-2 px-5 text-xs font-bold"
                >
                  {isSaving ? 'Saving...' : 'Save Credentials'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
