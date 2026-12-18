import type {
  CommentaryEventType,
  CommentaryLanguage,
  CommentarySpeakerId,
  LocalAudioPreferences,
} from '../../shared/types';

export type SoundCueType =
  | 'bid'
  | 'high_bid'
  | 'going_once'
  | 'going_twice'
  | 'sold'
  | 'unsold'
  | 'bot_win'
  | 'budget_warning'
  | 'auction_start'
  | 'auction_finish'
  | 'mass_drum'
  | 'guest_entry'
  | 'boing'
  | 'scratch'
  | 'shock'
  | 'heartbeat'
  | 'sad_trombone';

interface SpeechQueueItem {
  id: string;
  text: string;
  speaker: CommentarySpeakerId;
  language: CommentaryLanguage;
  priority: 'high' | 'normal';
  volume: number;
}

const HIGH_PRIORITY_EVENTS = new Set<CommentaryEventType>([
  'SOLD',
  'RECORD_PURCHASE',
  'UNSOLD',
  'UNSOLD_STAR',
  'ABOVE_25CR',
  'ABOVE_20CR',
  'GOING_TWICE',
  'SQUAD_COMPLETE',
]);

function getVoiceConfig(speaker: CommentarySpeakerId): { pitch: number; rate: number } {
  switch (speaker) {
    case 'balayya':
      return { pitch: 0.74, rate: 0.96 };
    case 'ravi':
      return { pitch: 0.82, rate: 1.04 };
    case 'harbhajan':
      return { pitch: 0.86, rate: 1.06 };
    case 'munna':
      return { pitch: 1.08, rate: 1.14 };
    case 'punju':
      return { pitch: 1.16, rate: 1.18 };
    case 'punch_pullaiah':
      return { pitch: 1.14, rate: 1.16 };
    case 'brahmi_mama':
      return { pitch: 1.22, rate: 1.08 };
    case 'build_babai':
      return { pitch: 0.92, rate: 1.05 };
    case 'bumper_babji':
      return { pitch: 0.88, rate: 1.02 };
    case 'kaushik':
      return { pitch: 1.06, rate: 1.08 };
    case 'raina':
      return { pitch: 1.02, rate: 1.06 };
    case 'vihari':
      return { pitch: 0.94, rate: 1.0 };
    case 'harsha':
      return { pitch: 0.96, rate: 1.01 };
    default:
      return { pitch: 1.0, rate: 1.04 };
  }
}

class AuctionSoundEngine {
  private ctx: AudioContext | null = null;
  private lastCueAt: Record<string, number> = {};
  private speechQueue: SpeechQueueItem[] = [];
  private isSpeaking = false;
  private queuedIds = new Set<string>();

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType,
    gainVal: number,
    startOffset = 0,
    endFreq?: number,
  ) {
    const ctx = this.getContext();
    if (!ctx || gainVal <= 0.005) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.min(0.45, gainVal), now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playCue(cue: SoundCueType, prefs: LocalAudioPreferences) {
    if (prefs.muteAll) return;

    const nowMs = Date.now();
    const last = this.lastCueAt[cue] ?? 0;
    if (nowMs - last < 180) return;
    this.lastCueAt[cue] = nowMs;

    const isMeme =
      cue === 'mass_drum' ||
      cue === 'guest_entry' ||
      cue === 'boing' ||
      cue === 'scratch' ||
      cue === 'shock' ||
      cue === 'bot_win' ||
      cue === 'sad_trombone';
    const vol = (isMeme ? prefs.sfxVolume : prefs.auctionVolume) * 0.35;
    if (vol <= 0.005) return;

    switch (cue) {
      case 'bid':
        this.playTone(540, 0.09, 'triangle', vol, 0, 720);
        break;
      case 'high_bid':
        this.playTone(320, 0.14, 'sawtooth', vol * 0.9, 0, 640);
        this.playTone(640, 0.18, 'triangle', vol, 0.08, 960);
        break;
      case 'going_once':
        this.playTone(210, 0.22, 'square', vol * 0.85, 0, 140);
        this.playTone(440, 0.25, 'triangle', vol * 0.7, 0.05);
        break;
      case 'going_twice':
        this.playTone(180, 0.18, 'sawtooth', vol * 0.9, 0, 110);
        this.playTone(220, 0.18, 'sawtooth', vol * 0.9, 0.14, 130);
        this.playTone(520, 0.35, 'triangle', vol * 0.8, 0.22, 660);
        break;
      case 'sold':
        this.playTone(523.25, 0.15, 'triangle', vol, 0);
        this.playTone(659.25, 0.15, 'triangle', vol, 0.1);
        this.playTone(783.99, 0.18, 'triangle', vol, 0.2);
        this.playTone(1046.5, 0.45, 'triangle', vol * 1.1, 0.3);
        break;
      case 'unsold':
      case 'sad_trombone':
        this.playTone(311, 0.22, 'sawtooth', vol * 0.7, 0, 293);
        this.playTone(293, 0.22, 'sawtooth', vol * 0.7, 0.24, 277);
        this.playTone(277, 0.42, 'sawtooth', vol * 0.7, 0.48, 220);
        break;
      case 'bot_win':
        this.playTone(340, 0.12, 'square', vol * 0.7, 0, 520);
        this.playTone(280, 0.18, 'square', vol * 0.7, 0.12, 190);
        break;
      case 'budget_warning':
      case 'heartbeat':
        this.playTone(95, 0.12, 'sine', vol * 1.2, 0, 55);
        this.playTone(90, 0.14, 'sine', vol * 1.0, 0.18, 50);
        break;
      case 'auction_start':
        this.playTone(440, 0.14, 'triangle', vol, 0);
        this.playTone(554, 0.14, 'triangle', vol, 0.11);
        this.playTone(659, 0.28, 'triangle', vol, 0.22);
        break;
      case 'auction_finish':
        this.playTone(523, 0.16, 'triangle', vol, 0);
        this.playTone(659, 0.16, 'triangle', vol, 0.12);
        this.playTone(784, 0.16, 'triangle', vol, 0.24);
        this.playTone(1046, 0.5, 'triangle', vol, 0.36);
        break;
      case 'mass_drum':
        this.playTone(130, 0.28, 'triangle', vol * 1.25, 0, 45);
        this.playTone(190, 0.16, 'sawtooth', vol * 0.65, 0.05, 80);
        break;
      case 'guest_entry':
        this.playTone(145, 0.16, 'sawtooth', vol * 0.95, 0, 95);
        this.playTone(392, 0.16, 'triangle', vol * 1.05, 0.08, 587);
        this.playTone(784, 0.28, 'triangle', vol * 1.1, 0.18);
        break;
      case 'boing':
        this.playTone(220, 0.32, 'sine', vol * 0.9, 0, 560);
        break;
      case 'scratch':
        this.playTone(900, 0.12, 'sawtooth', vol * 0.6, 0, 180);
        break;
      case 'shock':
        this.playTone(680, 0.1, 'sawtooth', vol * 0.85, 0, 320);
        this.playTone(480, 0.22, 'square', vol * 0.6, 0.08, 180);
        break;
    }
  }

  public stopCommentarySpeech() {
    this.speechQueue = [];
    this.isSpeaking = false;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser cancel failure
      }
    }
  }

  private pickVoice(
    voices: SpeechSynthesisVoice[],
    language: CommentaryLanguage,
    speaker: CommentarySpeakerId,
  ): SpeechSynthesisVoice | null {
    if (voices.length === 0) return null;
    const preferredLangs =
      language === 'hindi'
        ? ['hi-IN', 'en-IN', 'en-GB']
        : language === 'telugu'
          ? ['en-IN', 'te-IN', 'en-GB']
          : ['en-IN', 'en-GB', 'en-AU', 'en-US'];

    const pool: SpeechSynthesisVoice[] = [];
    for (const tag of preferredLangs) {
      const matched = voices.filter((v) => v.lang.toLowerCase().startsWith(tag.toLowerCase()));
      if (matched.length > 0) {
        pool.push(...matched);
        break;
      }
    }
    const candidates = pool.length > 0 ? pool : voices;
    let hash = 0;
    for (let i = 0; i < speaker.length; i++) {
      hash = (hash * 31 + speaker.charCodeAt(i)) % 997;
    }
    return candidates[hash % candidates.length] ?? null;
  }

  private flushSpeechQueue() {
    if (this.isSpeaking || this.speechQueue.length === 0) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const next = this.speechQueue.shift();
    if (!next) return;

    try {
      this.isSpeaking = true;
      const utter = new SpeechSynthesisUtterance(next.text);
      const voices = window.speechSynthesis.getVoices();
      const picked = this.pickVoice(voices, next.language, next.speaker);
      if (picked) utter.voice = picked;
      utter.lang = picked?.lang || (next.language === 'hindi' ? 'hi-IN' : 'en-IN');
      utter.volume = Math.min(1, Math.max(0, next.volume));

      const cfg = getVoiceConfig(next.speaker);
      utter.pitch = cfg.pitch;
      utter.rate = cfg.rate;

      const done = () => {
        this.isSpeaking = false;
        this.flushSpeechQueue();
      };
      utter.onend = done;
      utter.onerror = done;

      window.speechSynthesis.speak(utter);
    } catch {
      this.isSpeaking = false;
    }
  }

  public speakCommentary(
    lineId: string,
    text: string,
    speaker: CommentarySpeakerId,
    eventType: CommentaryEventType,
    language: CommentaryLanguage,
    prefs: LocalAudioPreferences,
  ) {
    if (
      prefs.muteAll ||
      prefs.showCommentary === false ||
      !prefs.speechSynthesisEnabled ||
      prefs.commentaryVolume <= 0.05
    ) {
      return;
    }
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (this.queuedIds.has(lineId)) return;

    this.queuedIds.add(lineId);
    if (this.queuedIds.size > 200) {
      const oldest = this.queuedIds.values().next().value;
      if (oldest) this.queuedIds.delete(oldest);
    }

    const priority: 'high' | 'normal' = HIGH_PRIORITY_EVENTS.has(eventType) ? 'high' : 'normal';

    if (priority === 'high') {
      // Drop stale normal banter so urgent auction calls play immediately without overlapping
      this.speechQueue = this.speechQueue.filter((item) => item.priority === 'high');
    } else if (this.speechQueue.length >= 2) {
      // Avoid stale queue backlog during rapid bidding wars
      this.speechQueue.shift();
    }

    this.speechQueue.push({
      id: lineId,
      text,
      speaker,
      language,
      priority,
      volume: prefs.commentaryVolume,
    });

    this.flushSpeechQueue();
  }
}

export const soundEngine = new AuctionSoundEngine();
