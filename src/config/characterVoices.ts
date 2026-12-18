import type { CommentarySpeakerId } from '../../shared/types';

export interface CharacterVoiceProfile {
  /** Public path to the reference .wav clip placed in public/voices/ */
  refAudioPath: string;
  /** Exact verbatim transcript spoken in the reference .wav clip */
  refText: string;
}

export interface VoiceCloneBotOption {
  id: CommentarySpeakerId;
  label: string;
  shortTag: string;
  sampleLine: string;
}

/** Visible commentator bots with cloned .wav reference voices */
export const VOICE_CLONE_BOTS: VoiceCloneBotOption[] = [
  {
    id: 'balayya',
    label: 'Balayya',
    shortTag: 'balayya',
    sampleLine: 'Jai Balayya! Ee player ki record bid padalsindhe table meeda!',
  },
  {
    id: 'munna',
    label: 'Muna Bhai',
    shortTag: 'muna_bhai',
    sampleLine: 'Arre bhaiyya! Hammer ready pettandi, ee lot sold ayipoyindhi!',
  },
  {
    id: 'kaushik',
    label: 'Kaushik',
    shortTag: 'kaushik',
    sampleLine: 'What a bidding war! Straight to twenty crores on the IPL auction table!',
  },
  {
    id: 'ravi',
    label: 'Ravi',
    shortTag: 'ravi',
    sampleLine: 'In the air and hammered! What a magnificent bid in the IPL auction!',
  },
  {
    id: 'punju',
    label: 'Punju',
    shortTag: 'punju',
    sampleLine: 'Mass entry bro! Ee round lo table motham shake avvalsindhe!',
  },
];

/**
 * Character voice cloning profiles mapped by CommentarySpeakerId.
 * Drop your reference .wav clips into public/voices/ and update each refText
 * to match the exact spoken transcript of that .wav file.
 */
export const CHARACTER_VOICES: Record<CommentarySpeakerId, CharacterVoiceProfile> = {
  balayya: {
    refAudioPath: '/voices/bala_krishna.wav',
    refText:
      'నిన్ను చంపడం నాకు ఇరానీ చాయ్ తాగినంత ఈజీ రా భాయ్. చావుకి ఇంచు దూరంలో ఉన్నావ్. ఏయ్ అన్న! ఏసేయాలన్నా?',
  },
  munna: {
    refAudioPath: '/voices/munna_bhai.wav',
    refText:
      'అయిపోయిందా మీది? ఆ? ఏంటి ఇందాకట్నుంచి సుర్రు సుర్రు అని తాగుతున్నారు? నాలుగు ముద్దలే దెంగి తాగారు. బకెట్ తెప్పించమంటారా అందులో స్నానం చేయొచ్చు. వెళ్ళండి, పూజ అయిపోయింది వెళ్ళండి.',
  },
  punju: {
    refAudioPath: '/voices/uniq_gamer.wav',
    refText:
      'ఫ్రెండ్స్ చెప్పురి మీరే చెప్పురి, నా మొడ్డలో గేమ్ ఇది, నా లంజపూకులో గేమ్ ఇది, నా గంట గేమ్ ఇది, నా లంజది గేమ్ ఇది. ఏం గేమ్ రా ఇది? నీ లంజపూకులో దెంగుదును.',
  },
  kaushik: {
    refAudioPath: '/voices/koushik.wav',
    refText:
      'హాయ్ గుడ్ ఈవెనింగ్, నమస్కారం, స్వాగతం, వెల్కమ్ టు స్టంప్ టేల్స్. నా పేరు కౌశిక్ అండ్ ఐపీఎల్ మినీ ఆక్షన్ ఇవాళ పూర్తయిపోయింది గోవాలో. ఇంకా మతీషా పతిరానా మబ్బులు విడిపోయాయి మామా బ్రో. ఏ మాటకి ఆ మాట అస్సలు అస్సలు ఎక్స్‌పెక్ట్ చేయలేదు. అంటే ఎవరూ కూడా అసలు తన వైపు వెళ్ళరేమో, వెళితే గిళితే బేస్ ప్రైస్ ఏమో అనుకుంటే ఏకంగా ఇరవై ఎనిమిది కోట్లు ఇచ్చారు ఎంఐ వాళ్ళు.',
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
    refText:
      'Guwahati! Joy Ahom! Joy Zubeen! We are in the Northeast. Assam is the state, and Guwahati is the venue for Match 2 in the three-match Muthoot FinCorp series between India and the West Indies.',
  },
  harsha: {
    refAudioPath: '/voices/harsha_bhogle.wav',
    refText: 'Placeholder transcript for Harsha Bhogle reference clip.',
  },
};
