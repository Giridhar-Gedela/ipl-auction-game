import { Volume2, VolumeX, X } from 'lucide-react';
import type {
  AuctionSettings,
  AuctionStatus,
  CommentaryIntensity,
  CommentaryLanguage,
  LocalAudioPreferences,
} from '../../shared/types';
import {
  getCommentaryBoothConfig,
  normalizeIntensity,
  normalizeLanguage,
} from '../game/commentaryEngine';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  isHost: boolean;
  auctionStatus?: AuctionStatus;
  roomSettings: AuctionSettings;
  onUpdateRoomSettings: (partial: Partial<AuctionSettings>) => void;
  audioPrefs: LocalAudioPreferences;
  onUpdateAudioPrefs: (next: LocalAudioPreferences) => void;
}

export function SettingsModal({
  isOpen,
  onClose,
  isHost,
  auctionStatus,
  roomSettings,
  onUpdateRoomSettings,
  audioPrefs,
  onUpdateAudioPrefs,
}: SettingsModalProps) {
  if (!isOpen) return null;
  const lobbyLocked = Boolean(auctionStatus && auctionStatus !== 'lobby');

  const activeLanguage = normalizeLanguage(roomSettings.commentaryLanguage);
  const activeIntensity = normalizeIntensity(roomSettings.commentaryIntensity, activeLanguage);
  const booth = getCommentaryBoothConfig(activeLanguage, activeIntensity);

  function handleLanguageChange(nextLang: CommentaryLanguage) {
    const forcedIntensity = normalizeIntensity(activeIntensity, nextLang);
    onUpdateRoomSettings({
      commentaryLanguage: nextLang,
      commentaryIntensity: forcedIntensity,
      commentaryCharacter: 'all',
    });
  }

  function handleIntensityChange(nextIntensity: CommentaryIntensity) {
    const safeIntensity = normalizeIntensity(nextIntensity, activeLanguage);
    onUpdateRoomSettings({
      commentaryIntensity: safeIntensity,
      commentaryCharacter: 'all',
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-xl bg-[#111114] border border-zinc-800 p-6 shadow-2xl space-y-6">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
          <div>
            <h2 id="settings-modal-title" className="font-display text-2xl font-semibold text-zinc-100">
              Room &amp; Sound Settings
            </h2>
            <p className="text-xs text-zinc-400">
              Host controls room language, assist tools, and toughness. Device audio stays personal.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-2 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Host-Synchronized Room & Commentary Settings */}
        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#D4AF37]">
            Room Controls {isHost ? '· Synced' : '· Host Controlled'}
          </h3>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-lang" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Language
              </label>
              <select
                id="set-lang"
                disabled={!isHost}
                value={activeLanguage}
                onChange={(e) => handleLanguageChange(e.target.value as CommentaryLanguage)}
                className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
              >
                <option value="telugu">Telugu</option>
                <option value="hindi">Hindi</option>
                <option value="indian_english">English</option>
              </select>
              <p className="text-[11px] text-zinc-400 mt-1.5">
                {booth.shortNames}
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="set-mode" className="block text-xs font-medium text-zinc-300">
                  Commentary Mode
                </label>
                {!booth.supportsUncensored && (
                  <span className="text-[11px] text-zinc-400">
                    Censored only
                  </span>
                )}
              </div>
              <select
                id="set-mode"
                disabled={!isHost}
                value={activeIntensity}
                onChange={(e) => handleIntensityChange(e.target.value as CommentaryIntensity)}
                className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
              >
                <option value="censored">Censored</option>
                <option value="uncensored" disabled={!booth.supportsUncensored}>
                  Uncensored
                </option>
              </select>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="set-toughness" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Rival Franchise Toughness
              </label>
              <select
                id="set-toughness"
                disabled={!isHost}
                value={roomSettings.aiDifficulty ?? 'medium'}
                onChange={(e) =>
                  onUpdateRoomSettings({
                    aiDifficulty: e.target.value as 'easy' | 'medium' | 'hard' | 'master',
                  })
                }
                className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-sm text-zinc-100 capitalize disabled:opacity-60"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
                <option value="master">Master</option>
              </select>
            </div>

            <div>
              <label htmlFor="set-timer" className="block text-xs font-medium text-zinc-300 mb-1.5">
                Bid Timer {lobbyLocked ? '(Locked)' : ''}
              </label>
              <select
                id="set-timer"
                disabled={!isHost || lobbyLocked}
                value={roomSettings.timerSeconds}
                onChange={(e) =>
                  onUpdateRoomSettings({
                    timerSeconds: Number(e.target.value) as 5 | 10 | 15 | 30,
                  })
                }
                className="w-full rounded-lg bg-[#09090B] border border-zinc-800 focus:border-[#D4AF37] focus:outline-none px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
              >
                <option value={5}>5 Seconds</option>
                <option value={10}>10 Seconds</option>
                <option value={15}>15 Seconds</option>
                <option value={30}>30 Seconds</option>
              </select>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isHost || lobbyLocked}
                checked={roomSettings.showPlayerStatsDuringBidding !== false}
                onChange={(e) =>
                  onUpdateRoomSettings({ showPlayerStatsDuringBidding: e.target.checked })
                }
                className="accent-[#D4AF37]"
              />
              Show Player Stats During Bidding {lobbyLocked ? '(Locked after start)' : ''}
            </label>

            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isHost}
                checked={roomSettings.enableAutoBid !== false}
                onChange={(e) => onUpdateRoomSettings({ enableAutoBid: e.target.checked })}
                className="accent-[#D4AF37]"
              />
              Allow Auto-Bid Ceiling (Players can set max auto-bid on target lots)
            </label>

            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isHost}
                checked={roomSettings.enableWeaknessAssist !== false}
                onChange={(e) => onUpdateRoomSettings({ enableWeaknessAssist: e.target.checked })}
                className="accent-[#D4AF37]"
              />
              Enable Squad Weakness Assist Tab
            </label>

            <label className="flex items-center gap-2.5 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                disabled={!isHost}
                checked={roomSettings.soundEffectsEnabled}
                onChange={(e) => onUpdateRoomSettings({ soundEffectsEnabled: e.target.checked })}
                className="accent-[#D4AF37]"
              />
              Room Sound &amp; Visual High-Bid Effects Enabled
            </label>
          </div>
        </section>

        {/* Personal Audio & Accessibility */}
        <section className="space-y-4 pt-4 border-t border-zinc-800">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-200">Your Device Audio & Accessibility</h3>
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

          <div className="grid sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label htmlFor="vol-cmt" className="block text-zinc-300 mb-1">
                Commentary Voice ({Math.round(audioPrefs.commentaryVolume * 100)}%)
              </label>
              <input
                id="vol-cmt"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={audioPrefs.commentaryVolume}
                onChange={(e) =>
                  onUpdateAudioPrefs({ ...audioPrefs, commentaryVolume: Number(e.target.value) })
                }
                className="w-full accent-[#D4AF37]"
              />
            </div>

            <div>
              <label htmlFor="vol-sfx" className="block text-zinc-300 mb-1">
                Meme SFX ({Math.round(audioPrefs.sfxVolume * 100)}%)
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

          <div className="flex flex-wrap gap-6 text-xs text-zinc-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={audioPrefs.speechSynthesisEnabled}
                onChange={(e) =>
                  onUpdateAudioPrefs({ ...audioPrefs, speechSynthesisEnabled: e.target.checked })
                }
                className="accent-[#D4AF37]"
              />
              Enable Browser Voice Readout (Free Web Speech API)
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={audioPrefs.reducedMotion}
                onChange={(e) =>
                  onUpdateAudioPrefs({ ...audioPrefs, reducedMotion: e.target.checked })
                }
                className="accent-[#D4AF37]"
              />
              Reduced Motion (Disable ₹15/20/25 Cr Screen Shake)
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
