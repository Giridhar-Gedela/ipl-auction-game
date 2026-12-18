import type {
  CommentaryCharacterMode,
  CommentaryEventType,
  CommentaryIntensity,
  CommentaryLanguage,
  CommentaryLine,
  CommentarySpeakerId,
} from '../../shared/types';

export interface CommentaryContext {
  playerName?: string;
  teamName?: string;
  teamCode?: string;
  bidAmountCr?: string;
  basePriceCr?: string;
  remainingBudgetCr?: string;
  outbidByCr?: string;
  bidderName?: string;
  previousBidderName?: string;
  squadCount?: number;
  isBot?: boolean;
}

export interface BoothSpeakerMeta {
  id: CommentarySpeakerId;
  name: string;
  shortRole: string;
  initials: string;
  isGuest?: boolean;
}

export interface CommentaryBoothConfig {
  title: string;
  shortNames: string;
  lead: BoothSpeakerMeta;
  analyst: BoothSpeakerMeta;
  guests?: BoothSpeakerMeta[];
  supportsUncensored: boolean;
}

export const SPEAKER_META: Record<CommentarySpeakerId, BoothSpeakerMeta> = {
  kaushik: { id: 'kaushik', name: 'Kaushik', shortRole: 'Telugu Lead', initials: 'KS' },
  vihari: { id: 'vihari', name: 'Hanuma Vihari', shortRole: 'Cricket Analyst', initials: 'HV' },
  munna: { id: 'munna', name: 'Munna Bhaiyya', shortRole: 'Mass Slang', initials: 'MB' },
  punju: { id: 'punju', name: 'Punju Prasad', shortRole: 'Gaming Meme Lead', initials: 'PP' },
  balayya: {
    id: 'balayya',
    name: 'Balayya Babu',
    shortRole: 'Guest Mass Hero',
    initials: 'BB',
    isGuest: true,
  },
  build_babai: {
    id: 'build_babai',
    name: 'Build Babai',
    shortRole: 'Guest Comedy',
    initials: 'BD',
    isGuest: true,
  },
  punch_pullaiah: {
    id: 'punch_pullaiah',
    name: 'Punch Pullaiah',
    shortRole: 'Guest TV Puncher',
    initials: 'PU',
    isGuest: true,
  },
  brahmi_mama: {
    id: 'brahmi_mama',
    name: 'Brahmi Mama',
    shortRole: 'Guest Comedy',
    initials: 'BM',
    isGuest: true,
  },
  bumper_babji: {
    id: 'bumper_babji',
    name: 'Bumper Babji',
    shortRole: 'Guest Cine Star',
    initials: 'BJ',
    isGuest: true,
  },
  raina: { id: 'raina', name: 'Suresh Raina', shortRole: 'Hindi Lead', initials: 'SR' },
  harbhajan: { id: 'harbhajan', name: 'Harbhajan Singh', shortRole: 'Cricket Analyst', initials: 'HS' },
  ravi: { id: 'ravi', name: 'Ravi Shastri', shortRole: 'Broadcast Lead', initials: 'RS' },
  harsha: { id: 'harsha', name: 'Harsha Bhogle', shortRole: 'Cricket Analyst', initials: 'HB' },
};

export function normalizeLanguage(lang: string): CommentaryLanguage {
  if (lang === 'hindi' || lang === 'indian_english') return lang;
  return 'telugu';
}

export function normalizeIntensity(
  intensity: string,
  language?: CommentaryLanguage | string,
): 'censored' | 'uncensored' {
  const normLang = language ? normalizeLanguage(language) : undefined;
  if (normLang === 'indian_english') return 'censored';
  if (intensity === 'uncensored' || intensity === 'street' || intensity === 'masala') {
    return 'uncensored';
  }
  return 'censored';
}

export function getCommentaryBoothConfig(
  rawLang: CommentaryLanguage | string,
  rawIntensity: CommentaryIntensity | string,
): CommentaryBoothConfig {
  const language = normalizeLanguage(rawLang);
  const intensity = normalizeIntensity(rawIntensity, language);

  if (language === 'indian_english') {
    return {
      title: 'Ravi Shastri & Harsha Bhogle',
      shortNames: 'Ravi Shastri & Harsha Bhogle',
      lead: SPEAKER_META.ravi,
      analyst: SPEAKER_META.harsha,
      supportsUncensored: false,
    };
  }

  if (language === 'hindi') {
    return {
      title: 'Suresh Raina & Harbhajan Singh',
      shortNames: 'Suresh Raina & Harbhajan Singh',
      lead: SPEAKER_META.raina,
      analyst: SPEAKER_META.harbhajan,
      supportsUncensored: true,
    };
  }

  if (intensity === 'uncensored') {
    return {
      title: 'Munna Bhaiyya & Punju Prasad',
      shortNames: 'Munna Bhaiyya & Punju Prasad',
      lead: SPEAKER_META.munna,
      analyst: SPEAKER_META.punju,
      guests: [
        SPEAKER_META.balayya,
        SPEAKER_META.build_babai,
        SPEAKER_META.punch_pullaiah,
        SPEAKER_META.brahmi_mama,
        SPEAKER_META.bumper_babji,
      ],
      supportsUncensored: true,
    };
  }

  return {
    title: 'Kaushik & Hanuma Vihari',
    shortNames: 'Kaushik & Hanuma Vihari',
    lead: SPEAKER_META.kaushik,
    analyst: SPEAKER_META.vihari,
    supportsUncensored: true,
  };
}

// =============================================================================
// 1. TELUGU — CENSORED (Kaushik + Hanuma Vihari) — STRICTLY TELUGLISH
// =============================================================================
const TELUGU_CENSORED_POOLS: Record<CommentaryEventType, { kaushik: string[]; vihari: string[] }> = {
  AUCTION_START: {
    kaushik: [
      'Ayyo baboi! Mega auction start ayindhi! 120 crores purse tho andharu table meeda ready ga unnaru!',
      'Emayyaa ee raccha! Kaushik here with Hanuma Vihari — 10 teams ready, gavel ready!',
    ],
    vihari: [
      'Welcome everyone! Ee mega auction lo right balance dorakadam chala important.',
      'First few marquee sets tone set chesthayi Kaushik. Purse control chala key factor.',
    ],
  },
  PLAYER_ENTER: {
    kaushik: [
      'Next star on the stage: {playerName}! Base price {basePriceCr} tho bidding hall ready!',
      'Andharu paddles pattandi — {playerName} enter ayyaru table meedaki!',
    ],
    vihari: [
      '{playerName} base price {basePriceCr}. Chuddam ye franchise tactical fit chusthundho.',
      'Interesting skill set from {playerName}. Purse management gurthu pettukondi teams.',
    ],
  },
  BASE_PRICE: {
    kaushik: [
      '{basePriceCr} opening ask for {playerName}! Evaru first step vestharu?',
      'Base price {basePriceCr} set ayindhi — smooth ga open cheyyandi owners!',
    ],
    vihari: [
      '{basePriceCr} is a very fair starting valuation for {playerName}.',
      'Opening bid {basePriceCr} daggariki ravadam key for early momentum.',
    ],
  },
  FIRST_BID: {
    kaushik: [
      'First paddle up! {teamCode} {bidAmountCr} tho {playerName} account open chesindhi!',
      'Ice broken! {teamName} {bidAmountCr} petti early intent chupinchindhi!',
    ],
    vihari: [
      'Clean opening move from {teamCode} at {bidAmountCr}. Smart way to test the room.',
      '{teamName} clearly wants {playerName} in their core group.',
    ],
  },
  BID: {
    kaushik: [
      'Super paddle raise {teamCode} nundi! {bidAmountCr} ki {playerName} race heat ekkindhi!',
      'Chukkalu choopinchaav {bidderName}! {teamName} quick ga {bidAmountCr} pettindhi!',
    ],
    vihari: [
      '{teamName} clear plan tho move avuthundhi. {playerName} ee role ki baga suit avutharu.',
      'Good tactical bid at {bidAmountCr}. Balance inka comfortable gane undhi.',
    ],
  },
  MULTIPLE_TEAMS: {
    kaushik: [
      'Ayyo baboi! Moodu-naalugu teams okesari paddle leputhunnayi {playerName} kosam!',
      'Full demand market lo! Multiple franchises {bidAmountCr} race lo enter ayyayi!',
    ],
    vihari: [
      'When three or more teams target the same skillset, price fast ga escalate avuthundhi.',
      '{teamCode} leads right now, kaani room lo chala interest kanipisthundhi.',
    ],
  },
  AGGRESSIVE_BID: {
    kaushik: [
      'Emayyaa ee jump! {teamCode} okkasariga {bidAmountCr} ki power bid vesindhi!',
      'Dummu repina aggression! {teamName} rivals ni shock lo padesindhi!',
    ],
    vihari: [
      'Bold jump to {bidAmountCr} by {teamCode} — trying to knock rivals out early.',
      'High-conviction move, kaani remaining purse margin gurthu undali.',
    ],
  },
  BOT_SURPRISE_BID: {
    kaushik: [
      'Chukkalu choopinchaav {bidderName}! Silent ga kurchoni {teamCode} sudden ga {bidAmountCr} bid vesindhi!',
      'Surprise strike! {teamName} silent sniper laaga {playerName} meeda attack chesindhi!',
    ],
    vihari: [
      'Disciplined franchise table value gap chusindhi — sudden move from {teamCode}!',
      'Rival owners relax avvagane {teamName} sharp ga trigger ayyindhi.',
    ],
  },
  ABOVE_5CR: {
    kaushik: [
      '5 crores cross ayindhi! Dummu repina bidding start ayindhi {teamCode}!',
      'Ayyo baboi! 5 Cr mark daatindhi — {playerName} ki demand peaks lo undhi!',
    ],
    vihari: [
      '5 Cr mark cross ayindhi ante teams {playerName} impact ni serious ga rate chesthunnayi.',
      'Ikkada nundi prathi increment purse strategy ni test chesthundhi.',
    ],
  },
  ABOVE_10CR: {
    kaushik: [
      '10 CRORES! Emayyaa ee raccha! {teamCode} taggatledhu asalaki!',
      '10 Cr club lo enter ayyaru {playerName}! Full applause hall lo!',
    ],
    vihari: [
      '10 Cr above velthunappudu squad depth gurthu pettukovali {teamName}.',
      'Big investment {bidAmountCr} — ee player match winner ga deliver cheyyali.',
    ],
  },
  ABOVE_15CR: {
    kaushik: [
      '15 crores daatindhi! Chukkalu choopinchaav {teamCode} — purse meeda serious heat!',
      'Ori verri auction veerudaa! {bidAmountCr} petti 15 Cr+ range loki vachhesaru!',
    ],
    vihari: [
      'High-stakes territory at {bidAmountCr}! {remainingBudgetCr} tho rest of the XI build cheyyali.',
      'Balance compromise avvakunda chuskovali {teamName}.',
    ],
  },
  ABOVE_20CR: {
    kaushik: [
      'Ayyo baboi! 20 crores aa! Stadium mottham shock lo undhi {teamCode}!',
      'Dummu repina bidding! {playerName} price 20 Cr mark daatindhi!',
    ],
    vihari: [
      '20 Cr investment ante captaincy leda core marquee anchor role expect chesthunnaru.',
      'Ee stage lo emotions pakkana petti remaining slots math calculate cheyyali.',
    ],
  },
  ABOVE_25CR: {
    kaushik: [
      '25 CRORES PLUS! Historic bid {teamCode}! Recordlu break ayyayi table meeda!',
      'Ori verri auction veerudaa! {bidAmountCr} petti blockbuster record rasaru!',
    ],
    vihari: [
      'Unbelievable scenes at {bidAmountCr}! Massive expectation on {playerName} this season.',
      'Franchise season story ee signing chuttu tiruguthundhi {teamName}.',
    ],
  },
  GOING_ONCE: {
    kaushik: [
      'GOING ONCE! {teamCode} {bidAmountCr} tho lead lo undhi — evaraina counter isthara?',
      'First call! Padandi twaraga, timer move avuthundhi!',
    ],
    vihari: [
      'Going once at {bidAmountCr}. Decision time for remaining franchises.',
      'Last few moments to test {teamCode} resolve on {playerName}.',
    ],
  },
  GOING_TWICE: {
    kaushik: [
      'GOING TWICE! Final call for {playerName} — {teamCode} lock cheyyabothundhi!',
      'Last 2 seconds! Gavel kinda padabothundhi!',
    ],
    vihari: [
      'Going twice — looks like {teamCode} will seal {playerName} at {bidAmountCr}.',
      'Final call on the desk. Disciplined pause from rival tables.',
    ],
  },
  SOLD: {
    kaushik: [
      'SOLD! {playerName} {teamCode} ki {bidAmountCr} ki vellipoyaru! Super signing!',
      'Gavel padindhi! {teamName} fans celebrations start cheyyandi — {remainingBudgetCr} left!',
    ],
    vihari: [
      'Solid addition for {teamName} at {bidAmountCr}. Playing XI combination baga set avuthundhi.',
      'Done deal! {playerName} experience {teamCode} dugout ki chala help avuthundhi.',
    ],
  },
  RECORD_PURCHASE: {
    kaushik: [
      'ALL-TIME ROOM RECORD! {teamCode} {bidAmountCr} tho {playerName} ni record signing ga konnandhi!',
      'Dummu repina record! Ee auction lo highest price tag {playerName} ki dakkindhi!',
    ],
    vihari: [
      'Highest sale of this mega auction so far at {bidAmountCr}! Remarkable commitment by {teamName}.',
      'That sets the benchmark for the entire evening, Kaushik!',
    ],
  },
  ABOVE_VALUE: {
    kaushik: [
      'Premium price pay chesaru {teamCode}! {bidAmountCr} ante demand baaga ekkuva undhi!',
      'Expected value kante konchem high ki vellindhi deal, kaani {teamName} full happy!',
    ],
    vihari: [
      '{teamCode} paid above market par at {bidAmountCr}, showing how badly they needed {playerName}.',
      'Role scarcity valla price konchem stretch ayindhi — performance tho justify cheyyali.',
    ],
  },
  UNSOLD: {
    kaushik: [
      'Ayyayyo! {playerName} ee round lo UNSOLD ayyaru — teams purse tight ga pattukunnayi!',
      'Silent room! {playerName} ki openings raledhu, next set lo chuddam!',
    ],
    vihari: [
      'Tactically franchises purse save chesthunnayi marquee slots kosam.',
      'Tough break for {playerName}. Role combinations match avvaledhu ee round lo.',
    ],
  },
  UNSOLD_STAR: {
    kaushik: [
      'SHOCKER! {playerName} lanti star player UNSOLD ayyaru! Hall mottham silent shock lo undhi!',
      'Ayyo baboi! Big-name star ki okka paddle kuda levaledhu — strategy level next level lo undhi!',
    ],
    vihari: [
      'Genuine surprise Kaushik! {playerName} caliber player unsold avvadam pure purse-strategy call.',
      'Franchises budgets lock cheskovadam valla pedda star miss ayyaru.',
    ],
  },
  OUTBID: {
    kaushik: [
      'Nannu munchesaav manthraa! {teamCode} vachhi {previousBidderName} bid ni outbid chesindhi!',
      'Plot twist! {teamName} sudden entry ichhi table flip chesindhi!',
    ],
    vihari: [
      'Sharp counter-bid from {teamCode}. {previousBidderName} budget discipline test avuthundhi.',
      'Quick response on the desk — momentum {teamName} side shift ayindhi.',
    ],
  },
  BOT_WIN: {
    kaushik: [
      'Chukkalu choopinchaav {teamCode}! Smart ga {playerName} ni {bidAmountCr} ki kottesindhi!',
      'Solid table strategy! Andharu chusthundagane {teamName} deal close chesindhi!',
    ],
    vihari: [
      'Calculated bidding by {teamCode}. Overpay cheyyakunda value pick teesukunnaru.',
      'Disciplined table strategy — purse manage chesthu quality add chesindhi.',
    ],
  },
  BANKRUPTCY: {
    kaushik: [
      'Nannu munchesaav manthraa! {teamCode} purse almost zero ki vachhesindhi — {remainingBudgetCr} matrame!',
      'Purse alarm mogindhi {teamName}! Ippudu smart base bargains matrame dikku!',
    ],
    vihari: [
      '{teamName} financial runway chala narrow ayindhi. Base-category scouting key now.',
      'Low remaining purse at {remainingBudgetCr} — disciplined pass strategy follow avvali.',
    ],
  },
  LAST_MINUTE_BID: {
    kaushik: [
      'Emayyaa ee raccha! Last-ball six laaga timer zero ayye mundu {teamCode} bid vesindhi!',
      'Gavel kinda paduthunte {teamCode} sniper entry ichhindhi! Timer reset!',
    ],
    vihari: [
      'Classic late-clock pressure play from {teamName}. Rivals react avvadaniki time thakkuva.',
      'Last-second raise at {bidAmountCr} — auction nerve test chesthunnaru!',
    ],
  },
  BIDDING_WAR: {
    kaushik: [
      'Dummu repina bidding war! Iddaru okariki okaru taggatledhu table meeda!',
      'Emayyaa ee raccha! {playerName} kosam full heat match nadusthundhi!',
    ],
    vihari: [
      'Two franchises strongly backing their valuation for {playerName}.',
      'Bidding war intensifying — purse ceiling gurinchi clear mind undali.',
    ],
  },
  CHEAP_BUY: {
    kaushik: [
      'Super steal {teamCode}! {bidAmountCr} ki {playerName} ante jackpot deal!',
      'Chukkalu choopinchaav! Smart value buy tho purse safe chesaru {teamName}!',
    ],
    vihari: [
      'Absolute bargain at {bidAmountCr}. High utility player with minimal purse impact.',
      'Top value efficiency for {teamCode} — ee pick tournament lo gold mine avochu.',
    ],
  },
  PURSE_LOW: {
    kaushik: [
      'Purse check {teamCode}! Inka {remainingBudgetCr} matrame undhi — jagratha!',
      'Konchem brake veyyandi {teamName}! Budget tight zone loki vachhesindhi!',
    ],
    vihari: [
      '{remainingBudgetCr} left — remaining slots fill cheyyadaniki careful allocation avasaram.',
      'Crucial budget phase for {teamCode}. Value picks meeda focus pettali.',
    ],
  },
  SQUAD_COMPLETE: {
    kaushik: [
      'Mega auction final bell! 10 franchises squads set ayyayi — trophy race ready!',
      'Super finish Kaushik-Vihari booth nundi! Final squad leaderboard chuddam padandi!',
    ],
    vihari: [
      'Every franchise has built its blueprint for the season. Great tactical battles all evening!',
      'Now it comes down to squad depth, balance, and budget efficiency scores!',
    ],
  },
  MOVIE_MEME: {
    kaushik: [
      'Blockbuster entry {teamCode}! Auction hall lo whistle worthy move!',
      'Interval bang laaga super bid twist ichharu!',
    ],
    vihari: [
      'Dramatic momentum swing on the table — fans ki pure entertainment.',
      'Big stage moment, but squad balance stays the priority.',
    ],
  },
  IDLE_BANTER: {
    kaushik: [
      'Vihari gaaru, owners anni calm ga calculation cheskuntunnaru anukunta!',
      'Table silent ga undhi kaani next marquee player ragane fire start avuthundhi!',
    ],
    vihari: [
      'Exactly Kaushik, smart teams big targets kosam purse preserve chesthunnayi.',
      'Calm before the storm — watch out for late counter-bids.',
    ],
  },
};

// =============================================================================
// 2. TELUGU — UNCENSORED (Munna Bhaiyya + Punju Prasad + Random Guests)
//    STRICTLY TELUGLISH (English alphabets only, zero Telugu Unicode)
// =============================================================================
const TELUGU_UNCENSORED_MAIN: Record<
  CommentaryEventType,
  { munna: string[]; punju: string[] }
> = {
  AUCTION_START: {
    munna: [
      'Arey bhai! Auction lo aadukuntunnara ra, leka bazaar pettara?! 120 crores tho evadu hero avuthado chuddam!',
      'Dengudu bidding start ayindhi ra! Burra intlo petti vachhara leka table meeda pedathara chupinchandi!',
    ],
    punju: [
      'Arey mama, idhi auction aa leka full gaming lobby aa?! Mic check cheskoni ready avvandi!',
      '10 squads dropped into the hot zone — zero lag, full clutch bidding starts now!',
    ],
  },
  PLAYER_ENTER: {
    munna: [
      'Next candidate {playerName} stage meedaki vachhadu! Base price {basePriceCr} — evadiki dammu undho chupinchandra!',
      '{playerName} entry ichhadu ra! Paddles ready cheyyandi, show modalayindhi!',
    ],
    punju: [
      'New challenger spawned: {playerName}! Base loot {basePriceCr} — evaru first push chestharo chuddam mama!',
      'Bro, {playerName} stats chusthunte lobby lo auto-pick vibes vasthunnayi!',
    ],
  },
  BASE_PRICE: {
    munna: [
      '{basePriceCr} base price ra! Intha chinna amount ki kuda alochisthunnara owners?!',
      '{playerName} tag {basePriceCr} — kaneesam starter bid kuda veyyalera?!',
    ],
    punju: [
      '{basePriceCr} entry fee mama! Warm-up button nokkandi evaraina!',
      'Low ping, fair {basePriceCr} price — press F to open bidding!',
    ],
  },
  FIRST_BID: {
    munna: [
      'Finally! {teamCode} {bidAmountCr} tho lock open chesindhi! Migatha vallu nidrapothunnara enti?!',
      '{teamName} first strike ichhindhi {bidAmountCr} — ippudu chuddam evadu counter vesthado!',
    ],
    punju: [
      'First blood {teamCode}! {bidAmountCr} tho {playerName} meeda account open chesaru mama!',
      'Boom! {teamName} pressed the trigger first at {bidAmountCr}!',
    ],
  },
  BID: {
    munna: [
      'Erripukaa! Inka penchuthunnada ra {teamCode}? Intlo printing press pettukunnada {bidderName}?!',
      'Nannu dengai manthraa! {teamName} gaadu evarni vadhile la ledu — direct {bidAmountCr}!',
    ],
    punju: [
      'Bro, ee {bidAmountCr} bid ki server kuda shock ayindhi! {teamCode} chill avvu konchem!',
      'Ee owner gameplay chusthunte rank push kuda oddu anipisthundhi mama!',
    ],
  },
  MULTIPLE_TEAMS: {
    munna: [
      'Entiraa ee gola! Naluguru owners okesari meeda paduthunnaru {playerName} kosam!',
      'Bazaar laaga maripoyindhi hall! Prathi table nundi {bidAmountCr} meeda fire vasthundhi!',
    ],
    punju: [
      'Hot drop location mama! Mottham lobby {playerName} okkadi meedake land ayindhi!',
      'Third-party, fourth-party attacks okesari! {teamCode} survive avuthundhaa?!',
    ],
  },
  AGGRESSIVE_BID: {
    munna: [
      'Chavagottav ra {teamCode}! Okka debba tho {bidAmountCr} ki egiripoyavu — budget guru mind block!',
      'Pichhi naa kodakaa, idhi increment aa leka rocket launch aa {teamName}?!',
    ],
    punju: [
      'No scope headshot bid by {teamCode} to {bidAmountCr}! Direct intimidation tactic bro!',
      'Full rush mode on chesadu {bidderName} — zero fear!',
    ],
  },
  BOT_SURPRISE_BID: {
    munna: [
      'Arey {teamCode} table silent ga kurchoni sudden ga {bidAmountCr} vesadu entra?!',
      'Andharu chusthundagane {teamName} okkasariga table meeda bomb pelchindhi!',
    ],
    punju: [
      'Silent camp chesi sudden ga third-party chesindhi mama! {teamCode} sniper mode on ayindhi!',
      'Bro, {teamName} clutch play chusthunte pro streamer laaga undhi!',
    ],
  },
  ABOVE_5CR: {
    munna: [
      '5 crores daatindhi ra! Asalaina mass warm-up start ayindhi {teamCode}!',
      'Entiraa ee gola! 5 Cr ke purse ki sweating modalayindhi!',
    ],
    punju: [
      '5 Cr level unlocked mama! {playerName} value graph vertical ga vellindhi!',
      'GG {teamCode}, 5 Cr zone lo battle heat ekkindhi!',
    ],
  },
  ABOVE_10CR: {
    munna: [
      'Ayyo baboi! 10 crores aa! Veedi intlo ATM undhaa leka RBI branch undhaa {teamCode}?!',
      'Nee yabba! 10 Cr ante joke kaadhu ra — {teamName} owner burra vaduthunnada leda?!',
    ],
    punju: [
      '10 Cr boss battle mode! {playerName} kosam {teamCode} inventory mottham burn chesthundhi!',
      'Mama, 10 Cr cross ayindhi — stream chat mottham spam avuthundhi!',
    ],
  },
  ABOVE_15CR: {
    munna: [
      'Erripukaa! 15 crores daatindhi ra! Sanka naakipothav {teamName}, {remainingBudgetCr} tho migatha squad ela kontav?!',
      'Chavagottav ra babu! 15 Cr+ zone loki vachhesaru, budget ICU lo undhi!',
    ],
    punju: [
      '15 CRORES ALERT! Screen kuda shake avuthundhi bro, {teamCode} wallet health 1 HP ki vachhesindhi!',
      'High-tier raid mama! {bidAmountCr} petti full risk lobby aaduthunnaru!',
    ],
  },
  ABOVE_20CR: {
    munna: [
      'Modda! 20 crores petti okka player ni konnav — migatha squad ni devudu chusukovala {teamCode}?!',
      'Ayyo baboi! 20 Cr aa! Stadium ownership kuda kalipi konnadu anukunta {teamName}!',
    ],
    punju: [
      '20 CRORES!! Bro server CPU melt avuthundhi! {playerName} kosam nuclear bid!',
      'Ultra-rare mythic drop price mama — {bidAmountCr}!!',
    ],
  },
  ABOVE_25CR: {
    munna: [
      'NUCLEAR BLAST RA! 25 Cr+ record break ayindhi! {teamCode} fans ippatinundi water packets ammukovali!',
      'Ee team owner ki buddhi undha ra? 25 Cr+ tho purse mottham flat chesesthunnadu!',
    ],
    punju: [
      '25 CRORES PLUS!! World record clutch mama! {teamName} broke the entire economy!',
      'GGs in chat! {bidAmountCr} — biggest boss fight in auction history!',
    ],
  },
  GOING_ONCE: {
    munna: [
      'GOING ONCE ra babu! {teamCode} {bidAmountCr}! Dammu unte mundhuku raandi!',
      'Nidralo unte lechi bid veyyandra! Gavel lechindhi!',
    ],
    punju: [
      'Zone closing in — Going Once at {bidAmountCr}! Any challengers in lobby?',
      'Timer ticking mama! {teamCode} lead hold chesthundhi!',
    ],
  },
  GOING_TWICE: {
    munna: [
      'GOING TWICE! Tarvatha naa daggara edavaku {previousBidderName}! Lock avvabothundhi!',
      'Final 2 seconds! Sniper lu unte fire cheyyandra!',
    ],
    punju: [
      'Final circle mama! Going Twice for {playerName} at {bidAmountCr}!',
      '2 seconds on the bomb timer — defuse or lose!',
    ],
  },
  SOLD: {
    munna: [
      'Dummu lepesav ra erripukaa! {playerName} {teamCode} ki {bidAmountCr} ki SOLD! Accountant edusthunnadu!',
      'Player ni konnadu gani, team ni nadipinchadam vaccha {teamName}?! {remainingBudgetCr} migilayi!',
    ],
    punju: [
      'MISSION PASSED! {playerName} {teamCode} squad lo {bidAmountCr} ki join ayyadu! Respect++!',
      'Chicken dinner deal mama! {teamName} {bidAmountCr} ki lock chesi {remainingBudgetCr} tho exit ayyaru!',
    ],
  },
  RECORD_PURCHASE: {
    munna: [
      'RECORD BREAKING MADNESS RA! {bidAmountCr} tho {playerName} auction charitra tiragaraasadu {teamCode}!',
      'Ayyo baboi! Ee season highest record {teamName} peru meeda fix ayindhi!',
    ],
    punju: [
      'NEW SERVER HIGH SCORE! {bidAmountCr} for {playerName} — {teamCode} just set the all-time lobby record!',
      'Clip that moment mama!! All-time record sale!',
    ],
  },
  ABOVE_VALUE: {
    munna: [
      'Intha rate petti konnav entra {teamCode}?! Market value kante double ichhesav {playerName} ki!',
      'Overpay king award {teamName} ke ivvali — {bidAmountCr} ki purse kariginchadu!',
    ],
    punju: [
      'Scam alert or masterclass? {teamCode} paid way above projected stats at {bidAmountCr}!',
      'Mama, overpay meter 999 ping ki vellindhi!',
    ],
  },
  UNSOLD: {
    munna: [
      'Arey paapam! Base price ki kuda evadu cheyyi ethaledhu ra {playerName}! Straight intiki parcel!',
      'Entiraa ee silent funeral! Market lo demand zero bhayya!',
    ],
    punju: [
      'Lobby kicked {playerName} back to spectator mode — zero bids mama!',
      'F in the chat! No squad wanted to spend right now!',
    ],
  },
  UNSOLD_STAR: {
    munna: [
      'AREY ENTI IDHI?! {playerName} lanti pedda star ni kuda unsold chesara ra kanjoos naa kodakallara?!',
      'Hall mottham coma lo undhaa?! Star player UNSOLD ayyadu, comedy peak lo undhi!',
    ],
    punju: [
      'BIGGEST TROLL OF THE AUCTION! S-tier legend {playerName} unsold ayyadu bro!!',
      'Error 404: Buyers not found for a superstar! Stream chat going crazy!',
    ],
  },
  OUTBID: {
    munna: [
      'Nannu dengai manthraa! {teamCode} vachhi {previousBidderName} mokham meeda bid kottesadu!',
      'HAHAHA! Intha sepu build-up ichhav {previousBidderName}, last ki {teamName} lepukellindhi!',
    ],
    punju: [
      'Loot stolen right out of {previousBidderName} hands! {teamCode} quick-swapped and won!',
      'Moye Moye moment for {previousBidderName} mama! {teamName} countered cleanly!',
    ],
  },
  BOT_WIN: {
    munna: [
      'Erripukalam ayyam ra! {teamCode} silent ga vachhi {playerName} ni {bidAmountCr} ki lepukellindhi!',
      'Rival owners siggu padandi! {teamName} chethilo clean bold ayyaru!',
    ],
    punju: [
      'Silent clutch in the lobby bro!! {teamCode} just 1v9 stole {playerName}!',
      'Entire hall got outplayed by a silent sniper bid at {bidAmountCr}!!',
    ],
  },
  BANKRUPTCY: {
    munna: [
      '120 crores tho vachhadu, ippudu auto ki kuda dabbulu levu ra {teamName}! {remainingBudgetCr} balance!',
      'Sanka naakipoyav {teamCode}! Ippudu stadium bayata samosalu ammukoni squad complete cheyyali!',
    ],
    punju: [
      'Wallet HP = 1%! {teamCode} only {remainingBudgetCr} left — eco-round pistols only now mama!',
      'Bankruptcy speedrun Any% WR by {teamName}!!',
    ],
  },
  LAST_MINUTE_BID: {
    munna: [
      'Chavagottav ra donga naa kodakaa {teamCode}! Timer zero ayye 1 second mundu bid vesaadu!',
      'Heart attack teppisthava entra {bidderName}?! Gavel air lo aagipoyindhi!',
    ],
    punju: [
      '0.1s CLUTCH DEFUSE BY {teamCode}!! Timer reset, {bidderName} pure streamer reflexes!',
      'Buzzer-beater snipe mama!! Rivals keyboard pagalagottestharu!',
    ],
  },
  BIDDING_WAR: {
    munna: [
      'Entiraa ee gola! Iddaru pichhi naa kodakallu pattu vadalatledhu — {playerName} navvukuntunnadu!',
      'Dengudu war zone ra babu! Purse lu pagilipothunnayi table meeda!',
    ],
    punju: [
      '1v1 custom room duel in the auction hall!! Neither squad backing off for {playerName}!',
      'Spam clicking war mama — mouse buttons breaking tonight!',
    ],
  },
  CHEAP_BUY: {
    munna: [
      'Daylight robbery ra {teamCode}! {bidAmountCr} ki {playerName} ante lottery tagilindhi!',
      'Migatha teams nidrapothunnaya?! {teamName} free ga Gold etthukellindhi!',
    ],
    punju: [
      'Free loot pickup mama!! {teamCode} stole {playerName} for {bidAmountCr}!',
      'Budget sniper play — S-tier value for peanuts!',
    ],
  },
  PURSE_LOW: {
    munna: [
      'Rey {teamCode}, inka {remainingBudgetCr} matram migilayi ra! Brake veyyandra babu!',
      'Purse chusthunte college month-end account gurthosthundhi — pure danger zone!',
    ],
    punju: [
      'Low mana alert {teamName}! Only {remainingBudgetCr} left — save cooldowns bro!',
      'Eco warning {teamCode}! Stop flexing and conserve cash!',
    ],
  },
  SQUAD_COMPLETE: {
    munna: [
      'Auction aypoyindhi ra babu! Evadu squad petti cup kodathado, evadu troll avuthado leaderboard chepthundhi!',
      'Dummu dulipam ivala! Full squad ratings chuddam padandi!',
    ],
    punju: [
      'Match finished, GGs all franchises! Final squad stats screen loaded!',
      'Time to check who built a God-squad and who trolled their purse mama!',
    ],
  },
  MOVIE_MEME: {
    munna: [
      'Interval bang kaadhu ra, idhi budget bang! Theatre mottham lechindhi!',
      'Hero entry ichhadu {teamCode}! Purse already ICU lo undhi!',
    ],
    punju: [
      'Cinematic plot twist mama! Background music intensify avuthundhi {bidAmountCr} daggara!',
      'Trailer kaadhu full climax live lo chusthunnam!',
    ],
  },
  IDLE_BANTER: {
    munna: [
      'Punju mama, ee owners anni chai taagadaniki vellara enti? Silent ayyaru!',
      'Rival tables pakkana kurchoni smile isthunnayi, edo pedda sketch vesaru!',
    ],
    punju: [
      'Server AFK check pettali anukunta Munna bhaiyya! Next marquee star ki waiting everyone!',
      'Calm lobby before the final zone fight!',
    ],
  },
};

// Random Guest Lines for Uncensored Telugu (Balayya Babu + Telugu Comedy Guests)
const TELUGU_GUEST_LINES: Record<
  'balayya' | 'build_babai' | 'punch_pullaiah' | 'brahmi_mama' | 'bumper_babji',
  Partial<Record<CommentaryEventType, string[]>> & { default: string[] }
> = {
  balayya: {
    BIDDING_WAR: [
      'Erripukkaa! Idhi bidding aa? Simham auction loki digindhi — back step vese blood maa vamsam lo ledhu!',
      'Oka adugu mundhuku vesthe auction motham shake avvali! Taggedhe le!',
    ],
    ABOVE_15CR: [
      'Records create cheyyadam maa blood lo undhi! 15 Cr+ tho charitra modalayindhi!',
      'Purse chusukune vallu audience lo kurchovali, table meeda kaadhu!',
    ],
    ABOVE_20CR: [
      'Nannu dengai manthraa! 20 Cr daatindhi ante adhi tsunami — table shake avvalsindhe!',
      'Okka saari commit ayithe purse maata nenu kuda vinnanu!',
    ],
    ABOVE_25CR: [
      'Records create cheyyadam maa blood lo undhi! 25 crores tho charitra tiragaraasam {teamCode}!',
      'Oka adugu mundhuku vesthe auction motham shake avvali! Historic {bidAmountCr}!',
    ],
    RECORD_PURCHASE: [
      'Records create cheyyadam maa blood lo undhi! {teamCode} {bidAmountCr} tho all-time record break chesindhi!',
      'Simham auction loki digindhi! {playerName} signing tho box-office pagilipoyindhi!',
    ],
    UNSOLD_STAR: [
      'Erripukkaa! Idhi bidding aa?! {playerName} lanti star ni unsold chesara — naa dialogue tho hall shake avvali!',
      'Simham oka adugu venakki vesthe malli double speed tho vasthundhi!',
    ],
    LAST_MINUTE_BID: [
      'Last ball six laaga 0.5 second mundu stamp veyyadam maa style! {teamCode} mass!',
      'Nannu dengai manthraa! Gavel kinda paduthunte deal flip chesav {teamCode}!',
    ],
    SOLD: [
      'Simham seal vesindhi! {playerName} {teamName} lo welcome — trophy maa intiki ravali!',
      'Records create cheyyadam maa blood lo undhi! Super finish {teamCode}!',
    ],
    default: [
      'Simham auction loki digindhi! Sound penchandi table meeda!',
      'Oka adugu mundhuku vesthe auction motham shake avvali!',
    ],
  },
  build_babai: {
    AGGRESSIVE_BID: [
      'Arey {teamCode}, build-up ichhama ledaa?! Monna oka tournament lo nene ilage double bid vesa telusaa!',
      'Aa jump chusava? Maa intlo ila chesthe trophy advance lo pampistharu!',
    ],
    ABOVE_15CR: [
      '15 Cr aa? Nenu moodu IPL teams ki advisor ga unappudu idhi naa pocket money ra!',
      'Build-up okkate kaadhu {teamName}, balance kuda naa range lo chuskovali!',
    ],
    ABOVE_VALUE: [
      'Overpay antunnara? Naa vision meeku artham kaadhu ra — {bidAmountCr} is just trailer!',
      'Maa ooru lo ilanti players kosam gold biscuits vesevallam!',
    ],
    default: [
      'Arey build-up thaggakudadhu! {teamCode} style chusthe nene gurthosthunna!',
      'Nenu table meeda unte gavel kuda salute koduthundhi telusaa!',
    ],
  },
  punch_pullaiah: {
    BOT_SURPRISE_BID: [
      'Arey comedy peak ayindhi! Andharu chai taaguthunte {teamCode} vachhi cup esukellindhi!',
      'Silent table kuda {bidAmountCr} bid vesindhi ante rival owners ki shock treatment guaranteed!',
    ],
    BOT_WIN: [
      'TV comedy show kante ekkuva entertainment ikkada undhi! {teamCode} manchi punch ichhindhi!',
      'Owners meeda super satire ra idhi — {teamName} silent ga {playerName} ni pattukellindhi!',
    ],
    OUTBID: [
      '{previousBidderName} face chudandi camera lo! {teamCode} counter punch tho expression change ayindhi!',
      'Instant punch! Idhi outbid kaadhu, live comedy roast!',
    ],
    default: [
      'Punch padindhaa ledaa table meeda?! {teamCode} timing super!',
      'Ee auction comedy series OTT lo release cheyyali!',
    ],
  },
  brahmi_mama: {
    BANKRUPTCY: [
      'Ayyo devudaa! {teamCode} purse chusthunte naa BP 200 ki vellindhi — {remainingBudgetCr} tho em kontav nayana?!',
      'Nannu ee table nundi bayataki teesukellandi babu! {teamName} account completely khali!',
    ],
    UNSOLD_STAR: [
      'Enti?! {playerName} kuda UNSOLD aa?! Naa kallu nammalekapothunnayi babu — idhi ekkadi nyayam?!',
      'Ayyo paapam! Pedda hero ki entry ticket dorakaledhu hall lo!',
    ],
    ABOVE_VALUE: [
      'Antha rate enduku pettav ra babu?! Naa gunde aagipothundhi {bidAmountCr} chusthunte!',
      'Purse chuskoni bid veyyandra, hospital bill kuda migaladhu!',
    ],
    default: [
      'Baboi ee table daggara nenu undalenu! Prathi second oka shock isthunnaru!',
      'Ayyayyo em jaruguthundhi ikkada —BP tablets teesukuraandi!',
    ],
  },
  bumper_babji: {
    LAST_MINUTE_BID: [
      'CUT! WHAT A CLIMAX SHOT {teamCode}!! Timer 0.2 seconds lo hero re-entry ichhadu!',
      'Interval bang scene ra babu! Camera zoom on {teamName}!',
    ],
    BIDDING_WAR: [
      'Action! Cut! Idhi climax fight kante mass ga undhi! {playerName} kosam blockbuster war!',
      'Background score penchandi! Two heroes clash live on the auction set!',
    ],
    MOVIE_MEME: [
      'Superhit scene! Audience whistle tho hall daddarillindhi!',
      'Full cinema climax vibes at {bidAmountCr}!',
    ],
    default: [
      'Lights, Camera, Gavel! Blockbuster auction shot by {teamCode}!',
      'Ee frame poster laaga print cheyyandi!',
    ],
  },
};

// =============================================================================
// 3. HINDI — SURESH RAINA + HARBHAJAN SINGH (CENSORED & UNCENSORED)
// =============================================================================
const HINDI_POOLS: Record<
  'censored' | 'uncensored',
  Record<CommentaryEventType, { raina: string[]; harbhajan: string[] }>
> = {
  censored: {
    AUCTION_START: {
      raina: [
        'Namaste doston! Mega Auction shuru ho gaya hai — 120 crore ke purse ke saath 10 teams ready hain!',
        'Yahan match jeetne ki neev rakhi jaati hai Bhajji paa — smart picks sabse zaroori!',
      ],
      harbhajan: [
        'Bilkul Raina bhai! Chak de phatte — dekhte hain kaun apna bowling attack aur middle order best banata hai!',
        'Table pe patience aur energy dono ka balance dikhana hoga!',
      ],
    },
    PLAYER_ENTER: {
      raina: [
        'Agla naam aaya hai {playerName}! Base price {basePriceCr} ke saath excitement badh rahi hai!',
        'Chaliye paddles taiyaar rakhiye — {playerName} stage pe aa chuke hain!',
      ],
      harbhajan: [
        '{playerName} ka base {basePriceCr} hai — dekhte hain kis team ke plan mein fit baithte hain.',
        'Yeh player dressing room mein positive energy laate hain Raina!',
      ],
    },
    BASE_PRICE: {
      raina: [
        '{basePriceCr} ka base price set hai {playerName} ke liye — kaun karega shuruat?',
        'Badhiya starting point hai {basePriceCr} — opening bid ka intezaar!',
      ],
      harbhajan: [
        '{basePriceCr} pe toh turant haath uthna chahiye, solid value hai!',
        'Chaliye, pehla daav kaun lagata hai dekhte hain.',
      ],
    },
    FIRST_BID: {
      raina: [
        'Pehla paddle utha {teamCode} ka! {bidAmountCr} pe {playerName} ki boli shuru!',
        '{teamName} ne {bidAmountCr} ke saath apna irada saaf kar diya hai!',
      ],
      harbhajan: [
        'Shabaash {teamCode}! Sahi waqt pe opening move khela hai!',
        'Ab dekhte hain kaunsi franchise takkar dene aati hai.',
      ],
    },
    BID: {
      raina: [
        '{teamCode} ne {bidAmountCr} pe mazboot boli lagayi hai {playerName} ke liye!',
        'Badhiya paddle raise {bidderName} ki taraf se — {teamName} poori taiyari ke saath aayi hai!',
      ],
      harbhajan: [
        'Balle balle! {teamCode} ka intent bilkul clear hai — {playerName} ko team mein chahiye!',
        '{bidAmountCr} abhi bhi comfortable range mein hai, par purse par nazar rakhein.',
      ],
    },
    MULTIPLE_TEAMS: {
      raina: [
        'Teen-chaar teams ek saath race mein aa gayi hain {playerName} ke liye!',
        'Har table pe halchal hai — {bidAmountCr} tak competition tez ho gaya!',
      ],
      harbhajan: [
        'Jab itni teams ek player ke peeche padti hain toh price tezi se upar jaata hai!',
        'Full excitement hall mein, {teamCode} abhi aage chal rahi hai!',
      ],
    },
    AGGRESSIVE_BID: {
      raina: [
        'Kya tezi dikhayi hai {teamCode} ne! Seedha {bidAmountCr} ki badi chhalang!',
        '{teamName} rivals ko turant pressure mein daalne ki koshish kar rahi hai!',
      ],
      harbhajan: [
        'Pura zor laga diya {teamCode} ne! Aise aggressive calls auction ka rukh badal dete hain!',
        'Bada jump {bidAmountCr} par — himmat aur bharosa dono dikha!',
      ],
    },
    BOT_SURPRISE_BID: {
      raina: [
        '{teamCode} table ne chaukanna kar diya! Chupchaap baith ke {bidAmountCr} ki bid daag di!',
        'Smart tactical move {teamName} ki taraf se!',
      ],
      harbhajan: [
        'Oye hoye! Silent table bhi cricket samajh ke attack kar rahi hai — {teamCode} full sharp!',
        'Rival owners dekhte reh gaye aur {teamName} ne chaunka maara!',
      ],
    },
    ABOVE_5CR: {
      raina: [
        '5 crore paar! {playerName} ke liye ab asli muqabla shuru hua hai!',
        '5 Cr ke upar jaake {teamCode} ne apni priority dikha di!',
      ],
      harbhajan: [
        '5 crore cross hote hi table ka temperature badh jaata hai Raina!',
        'Ab har 50 lakh team ke balance pe asar daalega.',
      ],
    },
    ABOVE_10CR: {
      raina: [
        '10 CRORE! Taaliyan honi chahiye — {playerName} 10 crore club mein shaamil!',
        '{teamCode} ne {bidAmountCr} rakh ke big statement diya hai!',
      ],
      harbhajan: [
        '10 crore bada bharosa hai bhai — {teamName} match-winner dhoondh rahi hai!',
        'Purse math dhyan mein rakhna zaroori hoga yahan se.',
      ],
    },
    ABOVE_15CR: {
      raina: [
        '15 crore cross! High-stakes territory mein entry {teamCode} ki — {remainingBudgetCr} bacha hai!',
        'Badi boli {bidAmountCr} par — {playerName} ke liye poori jaan laga di!',
      ],
      harbhajan: [
        '15 Cr+ matlab franchise apna marquee slot use kar rahi hai {teamName}!',
        'Ab bacha purse smartly manage karna hoga!',
      ],
    },
    ABOVE_20CR: {
      raina: [
        '20 CRORE!! Kya zabardast mahaul hai — {teamCode} aur {playerName} har taraf chha gaye!',
        '20 Cr paar kar diya {teamName} ne — pura hall hairaan hai!',
      ],
      harbhajan: [
        '20 crore pe jaake pressure aur umeed dono double ho jaate hain Raina!',
        'Amazing scenes on the auction table!',
      ],
    },
    ABOVE_25CR: {
      raina: [
        '25 CRORE PLUS! Itihaas ban gaya hai {teamCode} ke table par — {bidAmountCr}!',
        'Blockbuster signing ki taiyari — {playerName} super-elite bracket mein!',
      ],
      harbhajan: [
        'Kamaal kar diya {teamName} ne! Chak de phatte at {bidAmountCr}!',
        'Is season ki sabse badi kahani yahin likhi jaa rahi hai!',
      ],
    },
    GOING_ONCE: {
      raina: [
        'GOING ONCE! {teamCode} {bidAmountCr} pe lead kar rahi hai — koi aur aage badhega?',
        'Pehli pukaar! Jaldi faisla lijiye owners!',
      ],
      harbhajan: [
        'Going once at {bidAmountCr} — doosri teams calculator chala rahi hain!',
        'Mauka haath se nikalne wala hai!',
      ],
    },
    GOING_TWICE: {
      raina: [
        'GOING TWICE! Aakhiri call {playerName} ke liye {bidAmountCr} par!',
        'Gavel bas girne ko hai — {teamCode} deal pakki karti dikh rahi hai!',
      ],
      harbhajan: [
        'Going twice — lagta hai {teamName} yeh deal le jayegi!',
        'Final countdown chal raha hai!',
      ],
    },
    SOLD: {
      raina: [
        'SOLD! {playerName} jaate hain {teamCode} ke saath {bidAmountCr} mein! Shandaar signing!',
        'Gavel giri! {teamName} dugout mein khushi ki lehar — bacha purse {remainingBudgetCr}!',
      ],
      harbhajan: [
        'Bahut badhiya pick {teamCode}! {playerName} XI ko solid strength denge!',
        '{bidAmountCr} mein accha sauda — ab ground pe dhamaka hoga!',
      ],
    },
    RECORD_PURCHASE: {
      raina: [
        'ALL-TIME ROOM RECORD! {teamCode} ne {bidAmountCr} mein {playerName} ko sabse mehnga khiladi banaya!',
        'Naya itihaas likh diya {teamName} ne — {bidAmountCr} record sale!',
      ],
      harbhajan: [
        'Wah ji wah! Is auction ka sabse bada record toot gaya {bidAmountCr} par!',
        '{playerName} ke naam aaj ki sabse badi headline!',
      ],
    },
    ABOVE_VALUE: {
      raina: [
        'Market value se upar jaake kharida {teamCode} ne — {bidAmountCr} pe pura vishwas dikhaya!',
        'Role demand high thi, isliye {teamName} ne extra purse kharch kiya.',
      ],
      harbhajan: [
        'Thoda mehenga sauda zaroor hai at {bidAmountCr}, par zaroorat badi thi {teamCode} ko!',
        'Ab season mein performance se vasooli karni hogi!',
      ],
    },
    UNSOLD: {
      raina: [
        'Afsos! {playerName} is round mein UNSOLD rahe — teams apna budget bacha rahi hain.',
        'Koi paddle nahi utha — chaliye agle player ki taraf badhte hain!',
      ],
      harbhajan: [
        'Kabhi combination fit nahi baithata — aage mauka mil sakta hai {playerName} ko.',
        'Franchises purse reserve rakh rahi hain!',
      ],
    },
    UNSOLD_STAR: {
      raina: [
        'Bada jhatka! {playerName} jaise star khiladi UNSOLD reh gaye — poora hall hairaan!',
        'Kisi ne {playerName} pe bid nahi lagayi?! Strategy aaj bilkul alag level pe hai!',
      ],
      harbhajan: [
        'Yakeen nahi ho raha Raina! Itne bade player ka unsold jaana sabse bada surprise hai!',
        'Teams ne tight purse lock rakha hai aaj!',
      ],
    },
    OUTBID: {
      raina: [
        '{previousBidderName} se baazi chheen li {teamCode} ne! Seedha {bidAmountCr}!',
        'Quick twist — {teamName} ne aate hi table palat di!',
      ],
      harbhajan: [
        'Kya counter-attack kiya {teamCode} ne! Pressure waapas {previousBidderName} pe!',
        'Yeh hoti hai auction ki asli takkar!',
      ],
    },
    BOT_WIN: {
      raina: [
        '{teamCode} ne smartly {playerName} ko {bidAmountCr} mein pick kar liya!',
        'Cool aur calm bidding se {teamCode} table sab par bhaari pada!',
      ],
      harbhajan: [
        'Bina emotion ke sahi math khela {teamCode} ne — badhiya deal!',
        'Baaki tables dekhte rahe aur {teamName} game le gayi!',
      ],
    },
    BANKRUPTCY: {
      raina: [
        'Purse alarm! {teamName} ke paas sirf {remainingBudgetCr} bache hain ab!',
        'Ab {teamCode} ko base-price gems dhoondh ke squad poora karna hoga!',
      ],
      harbhajan: [
        '{remainingBudgetCr} mein ab har lakh sona hai {teamCode} — sambhal ke chalna!',
        'Budget khatam hone ke kareeb hai!',
      ],
    },
    LAST_MINUTE_BID: {
      raina: [
        'Aakhiri second pe chhakka! Timer khatam hone se pehle {teamCode} ki sniper bid!',
        'Gavel hawa mein ruk gayi {teamName} ki late entry se!',
      ],
      harbhajan: [
        'Waah! Last ball pe match palatne wali ada hai {teamCode} ki!',
        'Clock reset — dhadkanein tez ho gayi hain!',
      ],
    },
    BIDDING_WAR: {
      raina: [
        'Zordaar takkar chal rahi hai table par! Dono teams {playerName} ke liye peeche nahi hat rahin!',
        'Paddle rukne ka naam nahi le rahe — shandaar jung!',
      ],
      harbhajan: [
        'Ego aur strategy dono takra rahe hain! Dekhte hain kaun pehle rukta hai!',
        'Fans ke liye paisa-vasool drama!',
      ],
    },
    CHEAP_BUY: {
      raina: [
        'Kya steal deal hai {teamCode}! {bidAmountCr} mein {playerName} bilkul value pick!',
        'Purse bhi bacha aur player bhi solid — jackpot {teamName}!',
      ],
      harbhajan: [
        'Aisi smart buys hi aapko championship jeetwati hain Raina!',
        'Bahut badhiya bargain at {bidAmountCr}!',
      ],
    },
    PURSE_LOW: {
      raina: [
        'Savdhaan {teamCode}! Sirf {remainingBudgetCr} bacha hai — ab carefully bid karein!',
        'Budget red zone ke paas aa raha hai {teamName}!',
      ],
      harbhajan: [
        'Ab break lagane ka waqt hai {teamCode} — bache hue slots bhi bharne hain!',
        'Discipline rakhna sabse zaroori yahan se!',
      ],
    },
    SQUAD_COMPLETE: {
      raina: [
        'Mega Auction samapt hua! Sabhi 10 squads taiyaar — ab leaderboard pe result dekhte hain!',
        'Shandaar evening rahi Bhajji paa — ab trophies ki jung maidan pe hogi!',
      ],
      harbhajan: [
        'Chak de! Har team ne apni best strategy table pe rakh di — dekhte hain kaun top karta hai!',
        'Zabardast auction — maza aa gaya!',
      ],
    },
    MOVIE_MEME: {
      raina: [
        'Filmy twist aa gaya auction mein {teamCode} ki taraf se!',
        'Poora mahaul garma diya hai stage par!',
      ],
      harbhajan: [
        'Full entertainment aur drama chal raha hai {bidAmountCr} par!',
        'Blockbuster moment!',
      ],
    },
    IDLE_BANTER: {
      raina: [
        'Bhajji paa, lagta hai sab owners bade marquee players ke liye purse bacha rahe hain!',
        'Yeh shanti toofan se pehle ki hai!',
      ],
      harbhajan: [
        'Haan Raina, smart captains sahi ball ka intezaar karte hain!',
        'Agle naam pe phir dhamaka hoga!',
      ],
    },
  },
  uncensored: {
    AUCTION_START: {
      raina: [
        'Bhai log kursi pakad ke baitho! 120 crore leke aaye hain saare, aaj kisi ka purse nanga hoke jayega!',
        'Calculator khol lo Bhajji paa — aaj dimaag kam aur ego zyada chalne wali hai!',
      ],
      harbhajan: [
        'Oye hoye! Aaj table pe khoon-kharaba hoga bid ka — jo dara wo ghar gaya!',
        'Chak de! Dekhte hain kaun saala sher banta hai aur kaun bankrupt!',
      ],
    },
    PLAYER_ENTER: {
      raina: [
        'Lo bhai, {playerName} aa gaya stage pe! {basePriceCr} base hai — ab kanjoosi mat dikhana!',
        'Next target {playerName}! Paddles garm karo re!',
      ],
      harbhajan: [
        '{playerName} ka base {basePriceCr} hai — ab chhup ke mat baitho, aag lagao!',
        'Dekhte hain kaun {playerName} pe purse phodne ko taiyaar hai!',
      ],
    },
    BASE_PRICE: {
      raina: [
        '{basePriceCr} pe bhi soch rahe ho?! Itne mein toh stadium ke samose bhi nahi aate aajkal!',
        'Arre button dabao re {basePriceCr} pe!',
      ],
      harbhajan: [
        'Sasta maal hai {basePriceCr} pe — koi toh sharam karke haath uthao!',
        'Warm-up bid maaro jaldi!',
      ],
    },
    FIRST_BID: {
      raina: [
        'Lo {teamCode} ne khata khola {bidAmountCr} pe! Baaki sab kya sone aaye hain idhar?!',
        '{teamName} ne pehla thappad maara table pe — {bidAmountCr}!',
      ],
      harbhajan: [
        'Sher {teamCode}! Ab baakiyon ki fat rahi hai kya?!',
        'Shuruat kadak hui hai {bidAmountCr} pe!',
      ],
    },
    BID: {
      raina: [
        'Arre pagal ho gaya kya {teamCode}?! {bidAmountCr} pe bhi button daba raha hai, ghar mein chaapne ki machine hai kya?!',
        'Saala {teamName} kisi ko chhodne ke mood mein nahi hai {bidderName}!',
      ],
      harbhajan: [
        'Oye {teamCode}, dimaag bech ke aaya hai kya?! {bidAmountCr} thok diya seedha!',
        'Ego war shuru ho gayi hai Bhajji — purse ka kachra hone wala hai!',
      ],
    },
    MULTIPLE_TEAMS: {
      raina: [
        'Machli bazaar bana diya hall ko! Chaaron taraf se {playerName} pe bhauk rahe hain sab!',
        'Sab ek hi player ke peeche pagal ho gaye {bidAmountCr} par!',
      ],
      harbhajan: [
        'Sabko ek hi khiladi chahiye aaj — ab purse phatega kisi ek ka pakka!',
        'Full tamasha chal raha hai!',
      ],
    },
    AGGRESSIVE_BID: {
      raina: [
        'Kya besharmi wala jump maara {teamCode} ne — seedha {bidAmountCr}!! Accountant ko chakkar aa rahe hain!',
        '{teamName} ne sidha hammer maar di rivals ke muh pe!',
      ],
      harbhajan: [
        'Seedha bulldozer chala diya {teamCode} ne {bidAmountCr} pe! Koi rok ke dikhao!',
        'Aisi beizzati rival tables ki pehle kabhi nahi dekhi!',
      ],
    },
    BOT_SURPRISE_BID: {
      raina: [
        'Arre yeh {teamCode} kahan se tapka?! Chupke se aake {bidAmountCr} thok diya!',
        'Baaki owners sochte reh gaye aur {teamName} ne chaukka maar diya!',
      ],
      harbhajan: [
        'Oye silent table bhi gangsta ban gayi aaj!! {teamCode} ne seedha attack kar diya!',
        'Rivals ki naak ke neeche se deal uda rahe hain!',
      ],
    },
    ABOVE_5CR: {
      raina: [
        '5 crore paar! Abhi toh trailer hai aur {teamCode} ke paseene chhootne lage!',
        '{playerName} ka bhav rocket ban gaya!',
      ],
      harbhajan: [
        '5 Cr gaya bhai — yahan se jo dara wo mariyal!',
        'Purse ki band bajni shuru!',
      ],
    },
    ABOVE_10CR: {
      raina: [
        '10 CRORE!! Baap re! {teamCode} ke finance manager ke liye koi ambulance bulao yaar!',
        'Zameen bech ke aaya hai kya {bidderName}?! 10 Cr paar!',
      ],
      harbhajan: [
        '10 crore thok diye {teamName} ne! Ab {playerName} ne perform nahi kiya toh dugout mein hungama hoga!',
        'Kya pagalpan chha gaya hai table pe!',
      ],
    },
    ABOVE_15CR: {
      raina: [
        '15 CRORE PAAR! Marwa liya {teamCode}! Baaki ke players kya free mein laayega {teamName}?! {remainingBudgetCr} bacha hai!',
        'Purse ICU mein pahunch gaya {bidAmountCr} pe!',
      ],
      harbhajan: [
        '15 Cr+ jaake bhi shant nahi ho raha {teamCode} — aag lagadi jeb mein!',
        'Accountant resignation likh ke baitha hai!',
      ],
    },
    ABOVE_20CR: {
      raina: [
        '20 CRORE!! Is player ke saath stadium ki zameen bhi khareed li kya {teamCode}?!',
        'Saala poora budget jala diya {bidderName} ne ek hi aadmi pe!',
      ],
      harbhajan: [
        '20 Cr pe toh dil baith raha hai bhai! {playerName} ko ab batting, bowling, aur chai bhi pilani padegi!',
        'Dimaag chutti pe chala gaya sabka!',
      ],
    },
    ABOVE_25CR: {
      raina: [
        '25 CRORE!! NUCLEAR BLAST!! {teamCode} ke fans ab stadium ke bahar paani bechenge!',
        'Bankruptcy speedrun world record at {bidAmountCr}!',
      ],
      harbhajan: [
        'Oye 25 crore paar!! Saala itihaas aur economy dono phod diye {teamName} ne!',
        'Ab bhagwan hi bachaaye {teamCode} ke purse ko!',
      ],
    },
    GOING_ONCE: {
      raina: [
        'GOING ONCE re! {teamCode} {bidAmountCr} — himmat hai toh aage aao warna chup baitho!',
        'Neend kholo aur button dabao!',
      ],
      harbhajan: [
        'Pehli aawaz! Dum hai toh rok ke dikhao {teamCode} ko!',
        'Baaki tables ki hawa tight ho gayi!',
      ],
    },
    GOING_TWICE: {
      raina: [
        'GOING TWICE! Baad mein rona mat {previousBidderName}! Gavel girne wali hai!',
        'Last 2 seconds — fire karo warna gaya!',
      ],
      harbhajan: [
        'Doosri pukaar! {teamName} loot ke le jaa rahi hai {bidAmountCr} mein!',
        'Countdown khatam!',
      ],
    },
    SOLD: {
      raina: [
        'BIK GAYA SAALA! {playerName} ko {teamCode} ne {bidAmountCr} mein uda liya! Purse {remainingBudgetCr}!',
        'Gavel giri aur {teamName} ke accountant ka dil baith gaya!',
      ],
      harbhajan: [
        'Chak de! {teamCode} ne {bidAmountCr} phoonk ke {playerName} utha liya — ab dekhna hai khel!',
        'Deal lock, wallet shock!',
      ],
    },
    RECORD_PURCHASE: {
      raina: [
        'ALL-TIME RECORD TOD DIYA!! {teamCode} ne {bidAmountCr} mein {playerName} pe bomb phoda!',
        'Sabse mehnga sauda! {teamName} ka owner aaj kisi ki nahi sunega!',
      ],
      harbhajan: [
        'Oye baap re baap! {bidAmountCr} — aaj ke saare record dhool mein mila diye {teamCode} ne!',
        'Is auction ka sabse bada dhamaka!',
      ],
    },
    ABOVE_VALUE: {
      raina: [
        'Kya loot machayi hai agent ne! Market value se double deke {playerName} le liya {teamCode} ne at {bidAmountCr}!',
        'Overpay ka medal {teamName} ke gale mein daalo!',
      ],
      harbhajan: [
        'Paisa zyada aur akal kam dikh rahi hai {bidAmountCr} pe — par junoon kamaal ka hai!',
        'Mazaak bana diya budget sheet ka!',
      ],
    },
    UNSOLD: {
      raina: [
        'Bechara {playerName}! Kisi ne bhav tak nahi diya — seedha UNSOLD!',
        'Zero bids! Sab kanjoos ban ke baithe hain aaj!',
      ],
      harbhajan: [
        'Thanda kar diya room {playerName} pe — kisi ki jeb nahi khuli!',
        'Chaliye agle player ko bulao!',
      ],
    },
    UNSOLD_STAR: {
      raina: [
        'ARRE BESHARMOO! {playerName} jaise superstar ko UNSOLD chhod diya?! Dimag kharab ho gaya hai kya?!',
        'Sannata chha gaya hall mein! Big star bina ek bid ke bahar!',
      ],
      harbhajan: [
        'Oye sabse bada joke ho gaya aaj! {playerName} jaisa player unsold? Inka calculator kharab hai!',
        'Fans Twitter pe aag lagane wale hain ab!',
      ],
    },
    OUTBID: {
      raina: [
        'Kat gaya {previousBidderName}! Itni der se hawa baazi kar raha tha, {teamCode} ne aake uda diya!',
        'Moye Moye ho gaya {previousBidderName} ka! {teamName} ne {bidAmountCr} thok diya!',
      ],
      harbhajan: [
        'Chheen liya haath se! {teamCode} ne {previousBidderName} ki saari akad nikaal di!',
        'Aage badho bhai, {teamName} table pe raaj kar rahi hai!',
      ],
    },
    BOT_WIN: {
      raina: [
        'Bewakoof ban gaye sab! {teamCode} aake {playerName} ko {bidAmountCr} mein le gaya!',
        'Poore hall ki naak katwa di {teamName} ke silent sniper ne!',
      ],
      harbhajan: [
        'Oye {teamCode} ne sabko ullu bana diya! Cleanly loot maari!',
        'Jaago re franchise owners!',
      ],
    },
    BANKRUPTCY: {
      raina: [
        '120 crore leke aaya tha, ab auto ke paise bhi nahi bache {teamName}! Sirf {remainingBudgetCr}!',
        'Purse ka the-end ho gaya {teamCode} — ab bheekh maangne ki naubat!',
      ],
      harbhajan: [
        'Khali jeb {teamCode}! Ab toh 20 lakh ke saste picks se hi ghar chalana padega!',
        'Kangaal ho gaye bhaisaab!',
      ],
    },
    LAST_MINUTE_BID: {
      raina: [
        'Chor kahin ke! Timer khatam hone se 1 second pehle {teamCode} ne bid maar di!',
        'Dil muh mein aa gaya {bidderName}! Gavel ruk gayi!',
      ],
      harbhajan: [
        'Buzzer-beater chori {teamCode}! Rivals ke haath mein aaya nivala chheen liya!',
        'Pure evil genius move!',
      ],
    },
    BIDDING_WAR: {
      raina: [
        'Khooni jang chhid gayi hai! Dono pagal ek dusre ka purse phodne pe tule hain!',
        '{playerName} baith ke popcorn kha raha hoga abhi!',
      ],
      harbhajan: [
        'Koi peeche hatne ko taiyaar nahi — aaj ek team ka diwala nikalna pakka hai!',
        'Maaro ek dusre ki jeb pe hathoda!',
      ],
    },
    CHEAP_BUY: {
      raina: [
        'Din-dahade chori! {bidAmountCr} mein {playerName} utha liya {teamCode} ne!',
        'Baaki teams so rahi thi kya?! Free ka maal le gaya {teamName}!',
      ],
      harbhajan: [
        'Chori ka gold mil gaya {teamCode} ko {bidAmountCr} mein! Sab so rahe the hall mein!',
        'Jackpot loot!',
      ],
    },
    PURSE_LOW: {
      raina: [
        'Oye {teamCode}! Sirf {remainingBudgetCr} bache hain, brake laga warna paidal ghar jayega!',
        'Purse red alert pe hai {teamName}!',
      ],
      harbhajan: [
        'Haath rok le mere bhai {teamCode} — {remainingBudgetCr} se poora season nahi chalega!',
        'Danger zone mein ghus chuke ho!',
      ],
    },
    SQUAD_COMPLETE: {
      raina: [
        'Khel khatam, paisa hazam! Dekhte hain kiska squad baap nikla aur kiska flop!',
        'Leaderboard kholo re — asli roast ab shuru hoga!',
      ],
      harbhajan: [
        'Sabki asliyat leaderboard pe aane wali hai! Chak de!',
        'Kya tamasha auction tha aaj!',
      ],
    },
    MOVIE_MEME: {
      raina: [
        'Hero ki entry ho gayi! Par purse ka hero marne wala hai!',
        'Full Bollywood climax chal raha hai idhar!',
      ],
      harbhajan: [
        'Dialoguebaazi full on hai {bidAmountCr} par!',
        'Superhit tamasha!',
      ],
    },
    IDLE_BANTER: {
      raina: [
        'Arre owners so gaye kya sab?! Boli lagao re warna hum bore ho jayenge!',
        'Silent franchise konay mein baith ke has rahi hai!',
      ],
      harbhajan: [
        'Sannata dekh ke lagta hai agle player pe bada blast hone wala hai Raina!',
        'Jaago re owners!',
      ],
    },
  },
};

// =============================================================================
// 4. ENGLISH — CENSORED ONLY (Ravi Shastri + Harsha Bhogle)
// =============================================================================
const ENGLISH_CENSORED_POOLS: Record<CommentaryEventType, { ravi: string[]; harsha: string[] }> = {
  AUCTION_START: {
    ravi: [
      'Like a tracer bullet, the IPL Mega Auction is underway! Ten franchises, 120 crores each, and nerve will decide everything!',
      'Hold onto your seats — big purses, bold calls, and high theater await tonight!',
    ],
    harsha: [
      'Welcome to the IPL Mega Auction! You may not win the trophy in this room, Ravi, but you certainly shape your destiny here.',
      'Ten tables, crisp budgets, and fascinating tactical puzzles ahead of us.',
    ],
  },
  PLAYER_ENTER: {
    ravi: [
      'Into the arena strides {playerName}! Base price {basePriceCr} — let us see who wants him badly enough!',
      'Next on the stage is {playerName} at {basePriceCr}. Eyes on the paddles!',
    ],
    harsha: [
      '{playerName} arrives at a base ask of {basePriceCr}. Let us see which franchise identifies the tactical fit.',
      'A compelling profile in {playerName}. Watch how teams weigh value against purse space.',
    ],
  },
  BASE_PRICE: {
    ravi: [
      '{basePriceCr} is the opening marker for {playerName}. Who steps forward first?',
      'Base price {basePriceCr} on the board — time to open the shoulders!',
    ],
    harsha: [
      'At {basePriceCr}, that represents a measured entry point for {playerName}.',
      'Often the first paddle sets the psychological tone for the room.',
    ],
  },
  FIRST_BID: {
    ravi: [
      'And {teamCode} draws first blood at {bidAmountCr} for {playerName}! Straight off the middle!',
      'First paddle up from {teamName} at {bidAmountCr} — intent crystal clear!',
    ],
    harsha: [
      '{teamCode} breaks the ice cleanly at {bidAmountCr}. Now let us see who joins the conversation.',
      'Purposeful opening call by {teamName} for {playerName}.',
    ],
  },
  BID: {
    ravi: [
      'Crisp raise by {teamCode} to {bidAmountCr}! They are backing their instincts on {playerName}!',
      'Confident nod from {bidderName} — {teamName} refuses to let this slip!',
    ],
    harsha: [
      'Measured escalation to {bidAmountCr} by {teamCode}. They clearly see {playerName} in their core.',
      'Calm, deliberate bidding from {teamName} — every lakh calculated.',
    ],
  },
  MULTIPLE_TEAMS: {
    ravi: [
      'Everyone wants a piece of {playerName}! Three or more paddles flashing around the room!',
      'Now the room is buzzing — multiple franchises piling into {bidAmountCr}!',
    ],
    harsha: [
      'When multiple desks chase the same skill set, prices naturally accelerate.',
      '{teamCode} leads a crowded race right now — fascinating dynamics.',
    ],
  },
  AGGRESSIVE_BID: {
    ravi: [
      'BANG! What a statement jump to {bidAmountCr} by {teamCode} — trying to knock rivals clean out of the contest!',
      'Fearless aggression from {teamName}! Putting serious scoreboard pressure on the room!',
    ],
    harsha: [
      'A decisive leap to {bidAmountCr}. {teamCode} wants to send an unmistakable message of intent.',
      'Bold tactic by {teamName}, though every aggressive jump tests remaining depth.',
    ],
  },
  BOT_SURPRISE_BID: {
    ravi: [
      'Out of nowhere comes {teamCode}! Silent all round and suddenly firing at {bidAmountCr}!',
      'Cold-blooded precision from {teamName} — caught the whole room napping!',
    ],
    harsha: [
      'An intriguing intervention by the {teamCode} table at {bidAmountCr} — pure disciplined valuation at work.',
      'Just when rival owners relaxed, {teamName} fired cleanly.',
    ],
  },
  ABOVE_5CR: {
    ravi: [
      'Five crores and climbing! {playerName} has sparked real fire at {teamCode}!',
      'Past the 5 Cr barrier — now the heavy hitters step in!',
    ],
    harsha: [
      'Crossing 5 crores shifts the conversation from bargain hunting to core squad architecture.',
      '{teamName} signaling clear priority at {bidAmountCr}.',
    ],
  },
  ABOVE_10CR: {
    ravi: [
      'TEN CRORES! Right out of the top drawer from {teamCode} for {playerName}!',
      'Marquee territory at {bidAmountCr} — {teamName} swinging hard!',
    ],
    harsha: [
      'Ten crores is serious marquee currency. {teamCode} expects {playerName} to shape their season.',
      'Now purse discipline becomes paramount for {teamName}.',
    ],
  },
  ABOVE_15CR: {
    ravi: [
      'FIFTEEN CRORES!! Into the stratosphere! {teamCode} burning serious fuel with {remainingBudgetCr} left!',
      'High-voltage drama at {bidAmountCr} — {teamName} going all out for {playerName}!',
    ],
    harsha: [
      'At {bidAmountCr}, you are dedicating a precious 15 Cr+ bracket and leaving {remainingBudgetCr} for squad depth.',
      'An immense statement of belief from {teamName}.',
    ],
  },
  ABOVE_20CR: {
    ravi: [
      'TWENTY CRORES! Hold everything! {teamCode} smashing through the roof for {playerName}!',
      'What theater in this hall — {bidAmountCr} and nobody is blinking!',
    ],
    harsha: [
      'Twenty crores! You build the entire franchise spine around a signing of this magnitude.',
      'Immense nerve from {teamName} — let us see where the ceiling lies.',
    ],
  },
  ABOVE_25CR: {
    ravi: [
      'TWENTY-FIVE CRORES PLUS!! History written in gold ink by {teamCode} at {bidAmountCr}!',
      'Absolute blockbuster scenes — {teamName} have thrown everything at {playerName}!',
    ],
    harsha: [
      'Monumental scenes at {bidAmountCr}! That uses {teamCode} solitary 25 Cr+ slot in unforgettable fashion.',
      'A season-defining moment for {playerName} and {teamName}.',
    ],
  },
  GOING_ONCE: {
    ravi: [
      'GOING ONCE to {teamCode} at {bidAmountCr}! Last chance to jump in!',
      'First call — any brave souls left in the hall?',
    ],
    harsha: [
      'Going once at {bidAmountCr}. Rival analysts checking their remaining purse math.',
      '{teamCode} firmly in control right now.',
    ],
  },
  GOING_TWICE: {
    ravi: [
      'GOING TWICE! Hammer poised above the desk for {teamCode} at {bidAmountCr}!',
      'Final heartbeat before {playerName} is locked away!',
    ],
    harsha: [
      'Going twice — looks sealed for {teamName} unless a late intervention arrives.',
      'Final call on {playerName}.',
    ],
  },
  SOLD: {
    ravi: [
      'AND SOLD! Like a tracer bullet to {teamCode} for {bidAmountCr}! {remainingBudgetCr} left in the vault!',
      'Down comes the hammer! Welcome to {teamName}, {playerName}!',
    ],
    harsha: [
      'A defining acquisition for {teamCode} at {bidAmountCr}. He slots effortlessly into their tactical plan.',
      'Signed and sealed — {teamName} walks away pleased with {remainingBudgetCr} remaining.',
    ],
  },
  RECORD_PURCHASE: {
    ravi: [
      'ALL-TIME AUCTION RECORD!! {teamCode} shatters the ceiling at {bidAmountCr} for {playerName}!',
      'The biggest price tag of the evening belongs to {teamName} at {bidAmountCr}!',
    ],
    harsha: [
      'What a headline moment — {bidAmountCr} sets a new high-water mark for this mega auction!',
      '{playerName} becomes the centerpiece signing of the night for {teamCode}.',
    ],
  },
  ABOVE_VALUE: {
    ravi: [
      'Paying a hefty premium at {bidAmountCr}! {teamCode} clearly refused to leave empty-handed!',
      'Supply and demand in full swing — {teamName} stretched their wallet for {playerName}!',
    ],
    harsha: [
      '{teamCode} certainly paid above projected par at {bidAmountCr}, reflecting how scarce this skill set is.',
      'Expectations will match that investment for {teamName}.',
    ],
  },
  UNSOLD: {
    ravi: [
      'No paddles raised — {playerName} goes UNSOLD! Ruthless purse discipline tonight.',
      'Silent room and an UNSOLD stamp. Onto the next contender!',
    ],
    harsha: [
      'Auctions can be unforgiving when franchises guard their purses for specific role gaps.',
      'Tough break for {playerName}, perhaps another chance later.',
    ],
  },
  UNSOLD_STAR: {
    ravi: [
      'STUNNER IN THE HALL! A marquee name like {playerName} goes UNSOLD without a single bid!',
      'I cannot believe what we just saw — {playerName} walking away unsold!',
    ],
    harsha: [
      'One of the surprises of the evening, Ravi. A player of {playerName} pedigree going unsold speaks volumes about tight budgets.',
      'Franchises are clearly holding every rupee for later sets.',
    ],
  },
  OUTBID: {
    ravi: [
      'COUNTER-PUNCH! {teamCode} steps straight past {previousBidderName} to {bidAmountCr}!',
      'Just when {previousBidderName} got comfortable, {teamName} flips the script!',
    ],
    harsha: [
      'Clinical intervention by {teamCode}. Forces {previousBidderName} to recalculate value instantly.',
      'Momentum swings cleanly toward {teamName}.',
    ],
  },
  BOT_WIN: {
    ravi: [
      'Cold-blooded precision! {teamCode} snaps up {playerName} for {bidAmountCr}!',
      'Rivals hesitated, and {teamName} closed the deal cleanly!',
    ],
    harsha: [
      'Disciplined bidding by {teamCode} — zero ego, pure efficiency.',
      'Silent value-hunting tables are proving formidable opponents tonight.',
    ],
  },
  BANKRUPTCY: {
    ravi: [
      'Purse alarms blaring at {teamCode}! Just {remainingBudgetCr} left in the tank!',
      'Down to the bare bones for {teamName} — bargain hunting only from here!',
    ],
    harsha: [
      'Extremely tight financial runway at {remainingBudgetCr} for {teamCode}. Uncapped gems are the key now.',
      'Every remaining lakh must count for {teamName}.',
    ],
  },
  LAST_MINUTE_BID: {
    ravi: [
      'SNIPED AT THE BUZZER! {teamCode} rescues the clock at {bidAmountCr} with fractions left!',
      'Nerves of steel from {teamName} right before the gavel fell!',
    ],
    harsha: [
      'What timing from {teamCode} — clock resets and the psychological pressure flips immediately.',
      'Textbook late-clock auction craft!',
    ],
  },
  BIDDING_WAR: {
    ravi: [
      'GLOVES ARE OFF! Two franchises going toe-to-toe for {playerName} — pure cricket drama!',
      'Nobody is backing an inch! Classic IPL auction theater!',
    ],
    harsha: [
      'Two tables locked onto the exact same tactical need. Watch the purse ceilings closely!',
      'Intensity rising with every single paddle raise.',
    ],
  },
  CHEAP_BUY: {
    ravi: [
      'ABSOLUTE STEAL! {teamCode} pockets {playerName} for {bidAmountCr} while rivals napped!',
      'Smartest value grab of the set by {teamName}!',
    ],
    harsha: [
      'Outstanding budget efficiency at {bidAmountCr}. That preserves crucial purse for marquee stars.',
      'Championship squads are built on bargains like this.',
    ],
  },
  PURSE_LOW: {
    ravi: [
      'Caution light flashing for {teamCode} — only {remainingBudgetCr} left!',
      'Time to pump the brakes carefully, {teamName}!',
    ],
    harsha: [
      'With {remainingBudgetCr} left, {teamCode} cannot afford emotional bidding wars.',
      'Surgical precision required from here onward.',
    ],
  },
  SQUAD_COMPLETE: {
    ravi: [
      'And that seals the Mega Auction! Ten squads locked in — time to inspect the leaderboard!',
      'What an evening of nerve, strategy, and pure drama!',
    ],
    harsha: [
      'All ten squads are complete, Ravi. Now the balance, depth, and budget efficiency numbers tell the full story.',
      'A fascinating auction from first bid to final gavel.',
    ],
  },
  MOVIE_MEME: {
    ravi: [
      'Blockbuster prime-time theater right on the auction floor at {bidAmountCr}!',
      'Pure cinema from {teamCode}!',
    ],
    harsha: [
      'A dramatic momentum swing worthy of the big stage, {teamName}!',
      'Fans will savor every twist in this contest.',
    ],
  },
  IDLE_BANTER: {
    ravi: [
      'Brief pause in the storm, Harsha — every table eyeing the next big match-winner!',
      'Waiting for someone to light the fuse!',
    ],
    harsha: [
      'Sometimes the smartest bid in an auction is patience, Ravi. Expect fireworks soon.',
      'Every franchise is guarding its powder carefully.',
    ],
  },
};

// =============================================================================
// CENSORED / UNFILTERED TEXT SANITIZER (TELUGU & HINDI & ENGLISH)
// =============================================================================
export function sanitizeCensoredText(text: string): string {
  return text
    // Specific prompt-required Telugu phrases first
    .replace(/nannu dengai manthraa!?/gi, 'Nannu munchesaav manthraa!')
    .replace(/erripuk+aa?,?\s*em bidding ra!?/gi, 'Ori verri bidding veerudaa!')
    .replace(/erripuk+aa!?\s*idhi bidding aa\??/gi, 'Ori verri bidding veerudaa! Idhi bidding aa?')
    .replace(/dengudu bidding/gi, 'Dummu repina bidding!')
    .replace(/pichhi naa kodakallara/gi, 'Ori verri auction veerullara')
    .replace(/pichhi naa kodakaa/gi, 'Ori verri auction veerudaa!')
    .replace(/pichi na kodaka/gi, 'Ori verri auction veerudaa!')
    .replace(/chavagottav/gi, 'Chukkalu choopinchaav')
    .replace(/entiraa ee gola!?/gi, 'Emayyaa ee raccha!')
    // Additional Telugu uncensored slang -> clean funny Teluglish
    .replace(/erripukallara/gi, 'auction veerullara')
    .replace(/erripukalam/gi, 'surprise ayyam')
    .replace(/erripuk+aa/gi, 'boss')
    .replace(/lanjakodaka/gi, 'naughty bidder')
    .replace(/donga naa kodakaa/gi, 'clever sniper')
    .replace(/kanjoos naa kodakallara/gi, 'budget masters')
    .replace(/modda/gi, 'bomb')
    .replace(/gudha/gi, 'pocket')
    .replace(/puka/gi, 'guru')
    .replace(/sanka naakipothav/gi, 'trouble lo padathav')
    .replace(/sanka naakipoyav/gi, 'tight spot lo padavu')
    .replace(/dengai|dengaadu|dengindhi|dengudu/gi, 'dummu repindhi')
    // Hindi unfiltered slang -> clean funny Hinglish
    .replace(/\bsaala\b/gi, 'yaar')
    .replace(/\bpagal\b/gi, 'joshila')
    .replace(/\bkamina\b/gi, 'chatur')
    .replace(/\bbewakoof\b/gi, 'chaunk gaye')
    .replace(/\bmarwa liya\b/gi, 'risk le liya')
    .replace(/\bfat rahi hai\b/gi, 'tension badh rahi hai')
    .replace(/\bhawa tight\b/gi, 'pressure high')
    .replace(/\bnanga\b/gi, 'khaali')
    .replace(/\bphodne\b/gi, 'jeerne')
    .replace(/\bphod\b/gi, 'jeeta')
    // English profanity safety fallback
    .replace(/\b(fuck|fucking|shit|bastard|asshole|bitch)\b/gi, 'wild');
}

export const sanitizeFamilyFriendlyText = sanitizeCensoredText;

function applyTemplate(template: string, ctx: CommentaryContext): string {
  return template
    .replace(/\{playerName\}/g, ctx.playerName ?? 'this player')
    .replace(/\{teamName\}/g, ctx.teamName ?? 'that franchise')
    .replace(/\{teamCode\}/g, ctx.teamCode ?? 'TEAM')
    .replace(/\{bidAmountCr\}/g, ctx.bidAmountCr ?? 'big money')
    .replace(/\{basePriceCr\}/g, ctx.basePriceCr ?? 'base price')
    .replace(/\{remainingBudgetCr\}/g, ctx.remainingBudgetCr ?? 'low purse')
    .replace(/\{outbidByCr\}/g, ctx.outbidByCr ?? 'more')
    .replace(/\{bidderName\}/g, ctx.bidderName ?? 'Bidder')
    .replace(/\{previousBidderName\}/g, ctx.previousBidderName ?? 'rival')
    .replace(/\{squadCount\}/g, String(ctx.squadCount ?? 0));
}

const GUEST_ELIGIBLE_EVENTS = new Set<CommentaryEventType>([
  'ABOVE_15CR',
  'ABOVE_20CR',
  'ABOVE_25CR',
  'RECORD_PURCHASE',
  'BIDDING_WAR',
  'UNSOLD_STAR',
  'LAST_MINUTE_BID',
  'BOT_SURPRISE_BID',
  'BOT_WIN',
  'BANKRUPTCY',
  'ABOVE_VALUE',
  'AGGRESSIVE_BID',
  'OUTBID',
  'SOLD',
  'MOVIE_MEME',
]);

const CRITICAL_NO_GUEST_EVENTS = new Set<CommentaryEventType>([
  'AUCTION_START',
  'PLAYER_ENTER',
  'BASE_PRICE',
  'GOING_ONCE',
  'GOING_TWICE',
]);

function chooseScenarioGuest(eventType: CommentaryEventType): CommentarySpeakerId {
  const roll = Math.random();
  switch (eventType) {
    case 'RECORD_PURCHASE':
    case 'ABOVE_25CR':
    case 'ABOVE_20CR':
      return roll < 0.7 ? 'balayya' : 'build_babai';
    case 'ABOVE_15CR':
    case 'AGGRESSIVE_BID':
      return roll < 0.55 ? 'balayya' : 'build_babai';
    case 'UNSOLD_STAR':
    case 'BANKRUPTCY':
      return roll < 0.5 ? 'brahmi_mama' : 'balayya';
    case 'ABOVE_VALUE':
      return roll < 0.6 ? 'brahmi_mama' : 'build_babai';
    case 'BOT_SURPRISE_BID':
    case 'BOT_WIN':
    case 'OUTBID':
      return roll < 0.75 ? 'punch_pullaiah' : 'brahmi_mama';
    case 'LAST_MINUTE_BID':
    case 'BIDDING_WAR':
    case 'MOVIE_MEME':
      return roll < 0.5 ? 'balayya' : 'bumper_babji';
    default:
      return roll < 0.55 ? 'balayya' : 'punch_pullaiah';
  }
}

export class CommentaryEngine {
  private recentBySpeaker: Partial<Record<CommentarySpeakerId, string[]>> = {};
  private eventsSinceLastGuest = 3;

  private pickFromPool(
    speaker: CommentarySpeakerId,
    pool: string[],
    intensity: 'censored' | 'uncensored',
  ): string {
    const safePool = pool.length > 0 ? pool : ['What a moment on the auction floor!'];
    const recent = this.recentBySpeaker[speaker] ?? [];
    const candidates = safePool.filter((line) => !recent.includes(line));
    const finalPool = candidates.length > 0 ? candidates : safePool;
    const chosen = finalPool[Math.floor(Math.random() * finalPool.length)];

    recent.push(chosen);
    if (recent.length > 6) recent.shift();
    this.recentBySpeaker[speaker] = recent;

    return intensity === 'censored' ? sanitizeCensoredText(chosen) : chosen;
  }

  private getPoolForSpeaker(
    language: CommentaryLanguage,
    intensity: 'censored' | 'uncensored',
    speaker: CommentarySpeakerId,
    eventType: CommentaryEventType,
  ): string[] {
    if (language === 'indian_english') {
      const entry = ENGLISH_CENSORED_POOLS[eventType] ?? ENGLISH_CENSORED_POOLS.BID;
      return speaker === 'ravi' ? entry.ravi : entry.harsha;
    }

    if (language === 'hindi') {
      const entry = HINDI_POOLS[intensity][eventType] ?? HINDI_POOLS[intensity].BID;
      return speaker === 'raina' ? entry.raina : entry.harbhajan;
    }

    // Telugu (Teluglish)
    if (intensity === 'uncensored') {
      if (
        speaker === 'balayya' ||
        speaker === 'build_babai' ||
        speaker === 'punch_pullaiah' ||
        speaker === 'brahmi_mama' ||
        speaker === 'bumper_babji'
      ) {
        const guestPool = TELUGU_GUEST_LINES[speaker];
        return guestPool[eventType] ?? guestPool.default;
      }
      const entry = TELUGU_UNCENSORED_MAIN[eventType] ?? TELUGU_UNCENSORED_MAIN.BID;
      return speaker === 'munna' ? entry.munna : entry.punju;
    }

    const entry = TELUGU_CENSORED_POOLS[eventType] ?? TELUGU_CENSORED_POOLS.BID;
    return speaker === 'kaushik' ? entry.kaushik : entry.vihari;
  }

  public generateLines(params: {
    eventType: CommentaryEventType;
    context: CommentaryContext;
    characterMode?: CommentaryCharacterMode | string;
    language: CommentaryLanguage | string;
    intensity: CommentaryIntensity | string;
    includeDuoReply?: boolean;
    forceGuest?: CommentarySpeakerId | false;
    nowMs?: number;
  }): CommentaryLine[] {
    const language = normalizeLanguage(params.language);
    const intensity = normalizeIntensity(params.intensity, language);
    if (params.characterMode === 'off') return [];

    const booth = getCommentaryBoothConfig(language, intensity);
    const nowMs = params.nowMs ?? Date.now();
    const lines: CommentaryLine[] = [];

    const addLine = (meta: BoothSpeakerMeta, offsetMs: number) => {
      const pool = this.getPoolForSpeaker(language, intensity, meta.id, params.eventType);
      const raw = this.pickFromPool(meta.id, pool, intensity);
      const interpolated = applyTemplate(raw, params.context);
      const finalText = intensity === 'censored' ? sanitizeCensoredText(interpolated) : interpolated;

      lines.push({
        id: `cmt_${nowMs}_${meta.id}_${Math.random().toString(36).slice(2, 7)}`,
        speaker: meta.id,
        speakerName: meta.name,
        speakerRole: meta.shortRole,
        isGuest: Boolean(meta.isGuest),
        text: finalText,
        eventType: params.eventType,
        intensity,
        createdAt: nowMs + offsetMs,
      });
    };

    // Main duo always interacts naturally
    const leadFirst = Math.random() < 0.6;
    if (leadFirst) {
      addLine(booth.lead, 0);
      if (params.includeDuoReply !== false) addLine(booth.analyst, 100);
    } else {
      addLine(booth.analyst, 0);
      if (params.includeDuoReply !== false) addLine(booth.lead, 100);
    }

    // Random Guest Appearance System (STRICTLY Uncensored Telugu only, never every event, never interrupts critical calls)
    if (
      language === 'telugu' &&
      intensity === 'uncensored' &&
      !CRITICAL_NO_GUEST_EVENTS.has(params.eventType) &&
      params.forceGuest !== false
    ) {
      let chosenGuestId: CommentarySpeakerId | null = null;
      if (params.forceGuest) {
        chosenGuestId = params.forceGuest;
      } else if (GUEST_ELIGIBLE_EVENTS.has(params.eventType) && this.eventsSinceLastGuest >= 2) {
        const highDrama =
          params.eventType === 'RECORD_PURCHASE' ||
          params.eventType === 'ABOVE_25CR' ||
          params.eventType === 'ABOVE_20CR' ||
          params.eventType === 'UNSOLD_STAR';
        const chance = highDrama ? 0.52 : 0.24;
        if (Math.random() < chance) {
          chosenGuestId = chooseScenarioGuest(params.eventType);
        }
      }

      if (chosenGuestId) {
        this.eventsSinceLastGuest = 0;
        addLine(SPEAKER_META[chosenGuestId], 190);
      } else {
        this.eventsSinceLastGuest += 1;
      }
    } else {
      this.eventsSinceLastGuest += 1;
    }

    return lines;
  }
}

export function countTotalUniqueDialogues(): number {
  let count = 0;
  const addObj = (rec: Record<string, Record<string, string[]>>) => {
    for (const ev of Object.keys(rec)) {
      for (const sp of Object.keys(rec[ev])) {
        count += rec[ev][sp].length;
      }
    }
  };
  addObj(TELUGU_CENSORED_POOLS);
  addObj(TELUGU_UNCENSORED_MAIN);
  addObj(HINDI_POOLS.censored);
  addObj(HINDI_POOLS.uncensored);
  addObj(ENGLISH_CENSORED_POOLS);
  for (const g of Object.values(TELUGU_GUEST_LINES)) {
    for (const arr of Object.values(g)) {
      if (Array.isArray(arr)) count += arr.length;
    }
  }
  return count;
}
