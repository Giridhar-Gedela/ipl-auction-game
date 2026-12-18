import type {
  CommentaryEventType,
  CommentaryLanguage,
  CommentarySpeakerId,
  LocalAudioPreferences,
} from '../../shared/types';
import { CHARACTER_VOICES } from '../config/characterVoices';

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
  private audioCache = new Map<string, string>();
  private currentAudio: HTMLAudioElement | null = null;
  private speechGeneration = 0;
  private activeCloneAbort: AbortController | null = null;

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

  private clearCurrentAudio() {
    if (this.activeCloneAbort) {
      this.activeCloneAbort.abort();
      this.activeCloneAbort = null;
    }
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
  }

  public stopCommentarySpeech() {
    this.speechGeneration += 1;
    this.speechQueue = [];
    this.isSpeaking = false;
    this.clearCurrentAudio();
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
          ? ['te-IN', 'en-IN', 'en-GB']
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

  private speakWithBrowserFallback(item: SpeechQueueItem) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      this.isSpeaking = false;
      void this.flushSpeechQueue();
      return;
    }

    try {
      const utter = new SpeechSynthesisUtterance(item.text);
      const voices = window.speechSynthesis.getVoices();
      const picked = this.pickVoice(voices, item.language, item.speaker);
      if (picked) utter.voice = picked;

      const fallbackLang =
        item.language === 'telugu'
          ? 'te-IN'
          : item.language === 'hindi'
            ? 'hi-IN'
            : 'en-IN';
      utter.lang = fallbackLang;
      utter.volume = Math.min(1, Math.max(0, item.volume));

      const cfg = getVoiceConfig(item.speaker);
      utter.pitch = cfg.pitch;
      utter.rate = cfg.rate;

      const done = () => {
        this.isSpeaking = false;
        void this.flushSpeechQueue();
      };
      utter.onend = done;
      utter.onerror = done;

      window.speechSynthesis.speak(utter);
    } catch {
      this.isSpeaking = false;
      void this.flushSpeechQueue();
    }
  }

  private async playClonedAudioUrl(url: string, volume: number, gen: number): Promise<void> {
    if (gen !== this.speechGeneration) return;
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.pause();
      this.currentAudio.src = '';
      this.currentAudio = null;
    }
    const audio = new Audio(url);
    audio.volume = Math.min(1, Math.max(0, volume));
    this.currentAudio = audio;

    const finish = () => {
      if (this.currentAudio === audio) {
        this.currentAudio = null;
      }
      if (gen === this.speechGeneration) {
        this.isSpeaking = false;
        void this.flushSpeechQueue();
      }
    };

    audio.onended = finish;
    audio.onerror = finish;

    await audio.play();
  }

  private cacheClonedAudio(key: string, objectUrl: string) {
    if (this.audioCache.size >= 150) {
      const oldestKey = this.audioCache.keys().next().value;
      if (oldestKey) {
        const oldUrl = this.audioCache.get(oldestKey);
        this.audioCache.delete(oldestKey);
        if (oldUrl) URL.revokeObjectURL(oldUrl);
      }
    }
    this.audioCache.set(key, objectUrl);
  }

  private async flushSpeechQueue(): Promise<void> {
    if (this.isSpeaking || this.speechQueue.length === 0) return;

    const next = this.speechQueue.shift();
    if (!next) return;

    this.isSpeaking = true;
    const gen = this.speechGeneration;

    const profile = CHARACTER_VOICES[next.speaker];
    if (!profile?.refAudioPath) {
      this.speakWithBrowserFallback(next);
      return;
    }

    const cacheKey = `${next.speaker}:${next.text}`;

    try {
      let audioUrl = this.audioCache.get(cacheKey);
      if (!audioUrl) {
        const controller = new AbortController();
        this.activeCloneAbort = controller;

        const refRes = await fetch(profile.refAudioPath, { signal: controller.signal });
        const refContentType = refRes.headers.get('content-type') || '';
        if (!refRes.ok || refContentType.includes('text/html')) {
          throw new Error(`Reference audio unavailable at ${profile.refAudioPath}`);
        }
        const refBlob = await refRes.blob();
        if (gen !== this.speechGeneration) return;

        const formData = new FormData();
        formData.append('text', next.text);
        formData.append('ref_text', profile.refText);
        formData.append('ref_audio', refBlob, `${next.speaker}.wav`);

        const cloneRes = await fetch('/api/clone', {
          method: 'POST',
          body: formData,
          signal: controller.signal,
        });
        if (this.activeCloneAbort === controller) {
          this.activeCloneAbort = null;
        }
        if (gen !== this.speechGeneration) return;
        if (!cloneRes.ok) {
          throw new Error(`Voice clone proxy returned HTTP ${cloneRes.status}`);
        }

        const clonedBlob = await cloneRes.blob();
        if (gen !== this.speechGeneration) return;
        if (clonedBlob.size === 0) {
          throw new Error('Voice clone proxy returned empty audio');
        }
        audioUrl = URL.createObjectURL(clonedBlob);
        this.cacheClonedAudio(cacheKey, audioUrl);
      }

      if (gen !== this.speechGeneration) return;
      await this.playClonedAudioUrl(audioUrl, next.volume, gen);
    } catch (err) {
      if (gen !== this.speechGeneration) return;
      console.warn(
        `[VoiceClone] Falling back to browser SpeechSynthesis for "${next.speaker}":`,
        err instanceof Error ? err.message : err,
      );
      this.clearCurrentAudio();
      this.speakWithBrowserFallback(next);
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
    if (typeof window === 'undefined') return;
    if (this.queuedIds.has(lineId)) return;

    this.queuedIds.add(lineId);
    if (this.queuedIds.size > 200) {
      const oldest = this.queuedIds.values().next().value;
      if (oldest) this.queuedIds.delete(oldest);
    }

    const priority: 'high' | 'normal' = HIGH_PRIORITY_EVENTS.has(eventType) ? 'high' : 'normal';

    if (priority === 'high') {
      // Drop stale normal banter and interrupt active playback/fetch so urgent auction calls play immediately
      this.speechGeneration += 1;
      this.speechQueue = this.speechQueue.filter((item) => item.priority === 'high');
      this.clearCurrentAudio();
      this.isSpeaking = false;
      if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore browser cancel failure
        }
      }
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

    void this.flushSpeechQueue();
  }
}

export const soundEngine = new AuctionSoundEngine();
