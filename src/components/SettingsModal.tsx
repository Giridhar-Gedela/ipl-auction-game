import { Volume2, VolumeX, X } from 'lucide-react';
import type { AuctionSettings, LocalAudioPreferences } from '../../shared/types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isHost: boolean;
  roomSettings: AuctionSettings;
  onUpdateRoomSettings: (partial: Partial<AuctionSettings>) => void;
  audioPrefs: LocalAudioPreferences;
  onUpdateAudioPrefs: (next: LocalAudioPreferences) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  isHost,
  roomSettings,
  onUpdateRoomSettings,
  audioPrefs,
  onUpdateAudioPrefs,
}: SettingsModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl bg-[#111114] border border-zinc-800 p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 id="settings-modal-title" className="font-display text-2xl font-semibold text-zinc-100">
              Audio Settings
            </h2>
            <p className="text-xs text-zinc-400">
              Control auction sound effects and personal device preferences.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audio settings"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Room Sound Effects Toggle */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
            Room Sound {isHost ? '· Host Controlled' : '· Synced'}
          </h3>
          <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
            <input
              type="checkbox"
              disabled={!isHost}
              checked={roomSettings.soundEffectsEnabled}
              onChange={(e) => onUpdateRoomSettings({ soundEffectsEnabled: e.target.checked })}
              className="accent-[#D4AF37]"
            />
            Enable Auction Gavel &amp; Bid Sound Effects
          </label>
        </section>

        {/* Personal Audio & Accessibility */}
        <section className="space-y-4 pt-4 border-t border-zinc-800">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-200">Your Device Audio</h3>
            <button
              type="button"
              onClick={() =>
                onUpdateAudioPrefs({ ...audioPrefs, muteAll: !audioPrefs.muteAll })
              }
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                audioPrefs.muteAll
                  ? 'bg-rose-950/60 text-rose-300 border border-rose-800/70'
                  : 'bg-[#18181D] border border-zinc-800 text-zinc-200'
              }`}
            >
              {audioPrefs.muteAll ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              {audioPrefs.muteAll ? 'All Sounds Muted' : 'Mute All Sounds'}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label htmlFor="vol-sfx" className="block text-zinc-300 mb-1">
                Bid SFX ({Math.round(audioPrefs.sfxVolume * 100)}%)
              </label>
              <input
                id="vol-sfx"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioPrefs.sfxVolume}
                onChange={(e) =>
                  onUpdateAudioPrefs({ ...audioPrefs, sfxVolume: Number(e.target.value) })
                }
                className="w-full accent-[#D4AF37]"
              />
            </div>

            <div>
              <label htmlFor="vol-auc" className="block text-zinc-300 mb-1">
                Auction Gavel ({Math.round(audioPrefs.auctionVolume * 100)}%)
              </label>
              <input
                id="vol-auc"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioPrefs.auctionVolume}
                onChange={(e) =>
                  onUpdateAudioPrefs({ ...audioPrefs, auctionVolume: Number(e.target.value) })
                }
                className="w-full accent-[#D4AF37]"
              />
            </div>
          </div>

          <div className="text-xs text-zinc-300 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={audioPrefs.reducedMotion}
                onChange={(e) =>
                  onUpdateAudioPrefs({ ...audioPrefs, reducedMotion: e.target.checked })
                }
                className="accent-[#D4AF37]"
              />
              Reduced Motion (Simplify Hammer &amp; Celebration Animations)
            </label>
          </div>
        </section>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-[#D4AF37] hover:bg-[#E2C15A] text-[#09090B] font-semibold text-sm transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
