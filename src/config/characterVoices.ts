import type { CommentarySpeakerId } from '../../shared/types';

export interface CharacterVoiceProfile {
  /** Public path to the reference .wav clip placed in public/voices/ */
  refAudioPath: string;
  /** Exact verbatim transcript spoken in the reference .wav clip */
  refText: string;
}

/**
 * Character voice cloning profiles mapped by CommentarySpeakerId.
 * Drop your reference .wav clips into public/voices/ and update each refText
 * to match the exact spoken transcript of that .wav file.
 */
export const CHARACTER_VOICES: Record<CommentarySpeakerId, CharacterVoiceProfile> = {
  balayya: {
    refAudioPath: '/voices/bala_krishna.wav',
    refText: 'Placeholder transcript for Balayya Babu reference clip.',
  },
  munna: {
    refAudioPath: '/voices/munna_bhai.wav',
    refText: 'Placeholder transcript for Munna Bhaiyya reference clip.',
  },
  punju: {
    refAudioPath: '/voices/punju_prasad.wav',
    refText: 'Placeholder transcript for Punju Prasad reference clip.',
  },
  kaushik: {
    refAudioPath: '/voices/kaushik.wav',
    refText: 'Placeholder transcript for Kaushik reference clip.',
  },
  vihari: {
    refAudioPath: '/voices/hanuma_vihari.wav',
    refText: 'Placeholder transcript for Hanuma Vihari reference clip.',
  },
  build_babai: {
    refAudioPath: '/voices/build_babai.wav',
    refText: 'Placeholder transcript for Build Babai reference clip.',
  },
  punch_pullaiah: {
    refAudioPath: '/voices/punch_pullaiah.wav',
    refText: 'Placeholder transcript for Punch Pullaiah reference clip.',
  },
  brahmi_mama: {
    refAudioPath: '/voices/brahmi_mama.wav',
    refText: 'Placeholder transcript for Brahmi Mama reference clip.',
  },
  bumper_babji: {
    refAudioPath: '/voices/bumper_babji.wav',
    refText: 'Placeholder transcript for Bumper Babji reference clip.',
  },
  raina: {
    refAudioPath: '/voices/suresh_raina.wav',
    refText: 'Placeholder transcript for Suresh Raina reference clip.',
  },
  harbhajan: {
    refAudioPath: '/voices/harbhajan_singh.wav',
    refText: 'Placeholder transcript for Harbhajan Singh reference clip.',
  },
  ravi: {
    refAudioPath: '/voices/ravi_shastri.wav',
    refText: 'Placeholder transcript for Ravi Shastri reference clip.',
  },
  harsha: {
    refAudioPath: '/voices/harsha_bhogle.wav',
    refText: 'Placeholder transcript for Harsha Bhogle reference clip.',
  },
};
