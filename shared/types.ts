export type PlayerCategory = 'Elite' | 'Premium' | 'Base';

export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type BotPersonality = 'taklu_uncle' | 'panic_buyer' | 'budget_miser' | 'fanboy';

export type BotDifficulty = 'easy' | 'medium' | 'hard';

export type CommentaryCharacterMode = 'all' | 'off';

export type CommentaryLanguage = 'telugu' | 'hindi' | 'indian_english';

export type CommentaryIntensity = 'censored' | 'uncensored' | 'family';

export type CommentarySpeakerId =
  | 'kaushik'
  | 'vihari'
  | 'munna'
  | 'punju'
  | 'balayya'
  | 'build_babai'
  | 'punch_pullaiah'
  | 'brahmi_mama'
  | 'bumper_babji'
  | 'raina'
  | 'harbhajan'
  | 'ravi'
  | 'harsha';

export type RoomMode = 'solo' | 'multiplayer';

export type RoomPrivacy = 'private' | 'public';

export type AuctionFormat = 'mega' | 'playing_xi' | 'squad_16' | 'impact_squad' | 'quick';

export type PlayMode = 'auction' | 'draft';

export interface TeamLineup {
  playingXi: (string | null)[];
  impactSubs: (string | null)[];
}

export type AuctionStatus = 'lobby' | 'live' | 'paused' | 'trade' | 'finished';

export type AuctionCallPhase = 'bidding' | 'going_once' | 'going_twice' | 'rtm' | 'sold' | 'unsold';

export type AuctionSetCode =
  | 'M1'
  | 'BA1'
  | 'AL1'
  | 'WK1'
  | 'FA1'
  | 'SP1'
  | 'UBA'
  | 'UAL'
  | 'UWK'
  | 'UFA'
  | 'USP';

export interface Player {
  id: string;
  slug?: string;
  name: string;
  country: string;
  age: number;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle: string;
  bowlingDiscipline?: 'Pace' | 'Spin' | 'None';
  position?: string;
  category: PlayerCategory;
  starRating?: 1 | 2 | 3 | 4 | 5;
  basePriceLakhs: number;
  battingRating: number;
  bowlingRating: number;
  overallRating: number;
  setCode?: AuctionSetCode;
  setName?: string;
  setOrder?: number;
  fantasyPoints?: number;
  fanPulse?: number;
  fanPulseLabel?: string;
  matches?: number;
  runs?: number;
  battingAvg?: number;
  strikeRate?: number;
  wickets?: number;
  economy?: number;
  rating?: number;
  imageUrl?: string;
  previousTeamCode?: string;
  isSample?: boolean;
  // Model-ready v2 identity & role fields
  primarySquadSlot?: 'opener' | 'middle_order' | 'keeper' | 'all_rounder' | 'finisher' | 'bowler';
  isIndian?: 0 | 1;
  isOverseas?: 0 | 1;
  playerDemand?: 'Very High (Marquee)' | 'High' | 'Medium' | 'Low' | string;
  // Model-ready v2 pricing guardrails (in Crores)
  basePriceCr?: number;
  fairMarketValueCr?: number;
  minExpectedPriceCr?: number;
  maxAiBidCapCr?: number;
  priceVolatilityFactor?: number;
  valuePerCroreScore?: number;
  // Model-ready v2 competition & squad needs
  aiBaseInterestProb?: number;
  expectedCompetingTeams?: number;
  roleScarcityIndex?: number;
  needWeightWhenMissingRole?: number;
  needWeightWhenRoleFilled?: number;
  rtmThreatFlag?: 0 | 1;
  rtmUsed?: 'Yes' | 'No' | string;
  rtmTeam?: string | null;
  // Model-ready v2 history (empty numeric values kept strictly as null)
  team2026OrLastPlayed?: string | null;
  status20162026?: string | null;
  avgAuctionPriceCrClean?: number | null;
  latestPriceCr?: number | null;
}

export interface BotProfile {
  personality: BotPersonality;
  difficulty: BotDifficulty;
  thinkingDelayMs: number;
  favoriteNationality?: string;
  favoriteRole?: PlayerRole;
  favoritePlayerIds?: string[];
}

export interface RoomTeam {
  id: string;
  code: string;
  name: string;
  city: string;
  primaryColor: string;
  accentColor: string;
  purseLakhs: number;
  startingPurseLakhs: number;
  ownerType: 'human' | 'bot' | 'empty';
  ownerUserId: string | null;
  ownerName: string;
  botProfile: BotProfile | null;
  passedCurrentPlayer: boolean;
  connected: boolean;
  rtmRemaining?: number;
  isBotTakeover?: boolean;
}

export interface BidRecord {
  id: string;
  roomId: string;
  playerId: string;
  playerName: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  bidderName: string;
  isBot: boolean;
  amountLakhs: number;
  previousAmountLakhs: number;
  createdAt: number;
}

export interface PurchaseRecord {
  id: string;
  roomId: string;
  playerId: string;
  player: Player;
  teamId: string;
  teamCode: string;
  teamName: string;
  priceLakhs: number;
  isBot: boolean;
  botPersonality?: BotPersonality;
  purchasedAt: number;
}

export interface CommentaryLine {
  id: string;
  speaker: CommentarySpeakerId;
  speakerName: string;
  speakerRole?: string;
  isGuest?: boolean;
  text: string;
  eventType: CommentaryEventType;
  intensity: 'censored' | 'uncensored';
  createdAt: number;
}

export type CommentaryEventType =
  | 'AUCTION_START'
  | 'PLAYER_ENTER'
  | 'BASE_PRICE'
  | 'FIRST_BID'
  | 'BID'
  | 'MULTIPLE_TEAMS'
  | 'AGGRESSIVE_BID'
  | 'BOT_SURPRISE_BID'
  | 'ABOVE_5CR'
  | 'ABOVE_10CR'
  | 'ABOVE_15CR'
  | 'ABOVE_20CR'
  | 'ABOVE_25CR'
  | 'SOLD'
  | 'RECORD_PURCHASE'
  | 'ABOVE_VALUE'
  | 'UNSOLD'
  | 'UNSOLD_STAR'
  | 'OUTBID'
  | 'BOT_WIN'
  | 'BANKRUPTCY'
  | 'LAST_MINUTE_BID'
  | 'BIDDING_WAR'
  | 'CHEAP_BUY'
  | 'PURSE_LOW'
  | 'GOING_ONCE'
  | 'GOING_TWICE'
  | 'SQUAD_COMPLETE'
  | 'MOVIE_MEME'
  | 'IDLE_BANTER';

export interface AuctionSettings {
  startingPurseLakhs: number;
  timerSeconds: 5 | 10 | 15 | 30;
  defaultIncrementLakhs: number;
  enable25CrCap: boolean;
  enable15CrCap: boolean;
  enableTwoStarCap: boolean;
  maxPlayers25CrPlus: number;
  maxPlayers15CrPlus: number;
  maxTwoStarPlayers: number;
  maxSquadSize: number;
  botThinkingDelayMs: number;
  commentaryCharacter: CommentaryCharacterMode;
  commentaryLanguage: CommentaryLanguage;
  commentaryIntensity: CommentaryIntensity;
  soundEffectsEnabled: boolean;
  hostCommentaryVolume: number;
  showPlayerStatsDuringBidding?: boolean;
  auctionFormat?: AuctionFormat;
  playMode?: PlayMode;
  maxOverseasPlayers?: number;
  maxIndianPlayers?: number;
  rtmCardsPerTeam?: number;
  tradeWindowMinutes?: 2 | 5 | 10;
}

export interface LocalAudioPreferences {
  muteAll: boolean;
  showCommentary: boolean;
  commentaryVolume: number;
  sfxVolume: number;
  auctionVolume: number;
  speechSynthesisEnabled: boolean;
  reducedMotion: boolean;
  selectedVoiceBot?: CommentarySpeakerId | 'auto';
}

export type AuctionDropoutTag =
  | 'Role Filled'
  | 'Budget Cap'
  | 'Max Value Reached'
  | 'RTM Threat'
  | 'Overseas Cap';

export interface AuctionDropoutEntry {
  id: string;
  playerId: string;
  teamId: string;
  teamCode: string;
  tag: AuctionDropoutTag;
  createdAt: number;
}

export interface AuctionState {
  status: AuctionStatus;
  phase: AuctionCallPhase;
  currentPlayerIndex: number;
  currentPlayer: Player | null;
  currentBidLakhs: number;
  highestBidderTeamId: string | null;
  highestBidderTeamCode: string | null;
  highestBidderName: string | null;
  bidCountOnCurrentPlayer: number;
  distinctBiddersOnCurrentPlayer: string[];
  phaseStartedAt: number;
  deadlineAt: number;
  remainingMsWhenPaused: number | null;
  unsoldPlayerIds: string[];
  lastEventMessage: string | null;
  sequenceId: number;
  rtmPending?: RtmPendingState | null;
  tradeWindowDeadlineAt?: number | null;
  dropoutFeed?: AuctionDropoutEntry[];
}

export interface RtmPendingState {
  playerId: string;
  winningTeamId: string;
  winningTeamCode: string;
  formerTeamCode?: string;
  amountLakhs: number;
  eligibleTeamIds: string[];
  deadlineAt: number;
}

export interface DraftState {
  orderTeamIds: string[];
  currentRound: number;
  pickNumber: number;
  totalPicks: number;
  currentTeamId: string | null;
  direction: 1 | -1;
}

export interface TradeProposal {
  id: string;
  roomId: string;
  fromTeamId: string;
  toTeamId: string;
  offerPlayerId: string;
  requestPlayerId: string;
  offerPlayerIds: string[];
  requestPlayerIds: string[];
  offerCashLakhs?: number;
  requestCashLakhs?: number;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  createdAt: number;
  resolvedAt?: number;
}

export interface RoomMember {
  userId: string;
  username: string;
  teamId: string | null;
  connected: boolean;
  isHost: boolean;
  joinedAt: number;
}

export interface RoomChatMessage {
  id: string;
  roomId: string;
  userId: string;
  senderName: string;
  teamCode?: string | null;
  teamColor?: string | null;
  text?: string;
  mediaType?: 'gif' | 'image';
  mediaUrl?: string;
  createdAt: number;
}

export interface AuctionRoom {
  id: string;
  code: string;
  name: string;
  mode: RoomMode;
  privacy: RoomPrivacy;
  hostUserId: string;
  hostUsername: string;
  settings: AuctionSettings;
  teams: RoomTeam[];
  players: Player[];
  members: RoomMember[];
  auctionState: AuctionState;
  bids: BidRecord[];
  purchases: PurchaseRecord[];
  commentary: CommentaryLine[];
  chatMessages?: RoomChatMessage[];
  targetPlayerIdsByUser?: Record<string, string[]>;
  autoBidCapLakhsByUser?: Record<string, number | null>;
  lineupsByTeamId?: Record<string, TeamLineup>;
  draftState?: DraftState | null;
  trades?: TradeProposal[];
  sequenceHash?: string;
  createdAt: number;
  updatedAt: number;
}

export type WeaknessSlotKey =
  | 'openers'
  | 'middle_order'
  | 'keeper'
  | 'finisher'
  | 'new_ball'
  | 'mid_overs'
  | 'death';

export interface TeamWeaknessBucket {
  key: WeaknessSlotKey;
  label: string;
  have: number;
  target: number;
  status: 'filled' | 'partial' | 'empty';
}

export interface TeamWeaknessReport {
  teamId: string;
  buckets: TeamWeaknessBucket[];
  needs: string[];
  overseasCount: number;
}

export interface TeamStrengthReport {
  teamId: string;
  teamCode: string;
  teamName: string;
  primaryColor: string;
  ownerType: 'human' | 'bot' | 'empty';
  ownerName: string;
  botPersonality?: BotPersonality;
  squadCount: number;
  totalSpentLakhs: number;
  remainingPurseLakhs: number;
  battingStrength: number;
  bowlingStrength: number;
  allRounderBalance: number;
  squadDepth: number;
  budgetEfficiency: number;
  playerQuality: number;
  simulatedScore: number;
  totalFantasyPoints: number;
  avgFantasyPoints: number;
  totalFanPulse: number;
  avgFanPulse: number;
  squadBalanceScore: number;
  purseEfficiencyScore: number;
  compositeScore: number;
  starCounts: Record<number, number>;
  purchases: PurchaseRecord[];
}

export interface IplPointsTableRow {
  position: number;
  teamId: string;
  teamCode: string;
  teamName: string;
  primaryColor: string;
  played: number;
  won: number;
  lost: number;
  points: number;
  netRunRate: number;
  fantasyScore: number;
  fanPulse: number;
}

export interface FinalAuctionReport {
  leaderboard: TeamStrengthReport[];
  bestOverallWinner: TeamStrengthReport | null;
  hottestFranchise: TeamStrengthReport | null;
  fanPulseLeaderboard: TeamStrengthReport[];
  pointsTable: IplPointsTableRow[];
  seasonWinner: IplPointsTableRow | null;
  seasonRunnerUp: IplPointsTableRow | null;
  biggestSteal: { purchase: PurchaseRecord; fantasyValueScore: number } | null;
  worstOverpay: { purchase: PurchaseRecord; overpayLakhs: number } | null;
  highestFantasySquad: TeamStrengthReport | null;
  hottestFanPulseSquad: TeamStrengthReport | null;
  mostExpensivePurchase: PurchaseRecord | null;
  cheapestPurchase: PurchaseRecord | null;
  bestValuePurchase: { purchase: PurchaseRecord; valueRatio: number } | null;
  mostExpensiveUnsold: Player | null;
  biggestOverpayer: { teamName: string; teamCode: string; overpayLakhs: number } | null;
  mostDisciplinedTeam: TeamStrengthReport | null;
  mostBankruptTeam: TeamStrengthReport | null;
  botAwards: {
    title: string;
    teamName: string;
    personality: string;
    reason: string;
  }[];
  humanVsBot: {
    humanAvgScore: number;
    botAvgScore: number;
    humanCount: number;
    botCount: number;
    winnerType: 'human' | 'bot' | 'tie';
  };
}

export interface AuthUser {
  id: string;
  username: string;
  email?: string;
  isGuest: boolean;
}
