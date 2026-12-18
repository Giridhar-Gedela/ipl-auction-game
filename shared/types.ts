export type PlayerCategory = 'Elite' | 'Premium' | 'Base';

export type PlayerRole = 'Batter' | 'Bowler' | 'All-Rounder' | 'Wicketkeeper';

export type BotPersonality = 'taklu_uncle' | 'panic_buyer' | 'budget_miser' | 'fanboy';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'master';

export type GameFormat = 'mega_auction' | 'impact_squad' | 'quick_auction' | 'playing_xi';

export type PickMode = 'auction' | 'draft';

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

export type AuctionStatus =
  | 'lobby'
  | 'live'
  | 'paused'
  | 'recall'
  | 'trade'
  | 'season'
  | 'finished';

export type AuctionCallPhase =
  | 'bidding'
  | 'going_once'
  | 'going_twice'
  | 'rtm_pending'
  | 'sold'
  | 'unsold';

export type RtmStage = 'ask_former' | 'ask_winner_counter' | 'ask_former_final';

export interface RtmState {
  stage: RtmStage;
  formerTeamId: string;
  formerTeamCode: string;
  formerTeamName: string;
  winnerTeamId: string;
  winnerTeamCode: string;
  winnerTeamName: string;
  matchedBidLakhs: number;
  counterBidLakhs?: number;
  formerCanAffordCounter?: boolean;
}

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

export type BatPhaseTag = 'Opener' | 'Middle Order' | 'Finisher';
export type BowlPhaseTag = 'Powerplay' | 'Middle' | 'Death';

export interface Player {
  id: string;
  slug?: string;
  name: string;
  country: string;
  isOverseas?: boolean;
  age: number;
  role: PlayerRole;
  battingStyle: string;
  bowlingStyle: string;
  bowlingDiscipline?: 'Pace' | 'Spin' | 'None';
  position?: string;
  category: PlayerCategory;
  starRating: 1 | 2 | 3 | 4 | 5;
  basePriceLakhs: number;
  battingRating: number;
  bowlingRating: number;
  overallRating: number;
  fairPriceCr?: number;
  maxPriceCr?: number;
  minPriceCr?: number;
  auctionAppearances?: number;
  primaryBatPhase?: BatPhaseTag;
  primaryBowlPhase?: BowlPhaseTag;
  vsSpinTag?: string;
  vsPaceTag?: string;
  vsSpinSr?: number;
  vsPaceSr?: number;
  setCode?: AuctionSetCode;
  setName?: string;
  setOrder?: number;
  fantasyPoints?: number;
  fanPulse?: number;
  fanPulseLabel?: string;
  matches?: number;
  runs?: number;
  balls?: number;
  fours?: number;
  sixes?: number;
  battingAvg?: number;
  strikeRate?: number;
  runsConceded?: number;
  ballsBowled?: number;
  wickets?: number;
  economy?: number;
  rating?: number;
  previousTeamId?: string;
  previousTeamCode?: string;
  imageUrl?: string;
  isSample?: boolean;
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
  rtmCardsLeft?: number;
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
  isRetained?: boolean;
  isRtm?: boolean;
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
  gameFormat?: GameFormat;
  pickMode?: PickMode;
  startingPurseLakhs: number;
  timerSeconds: 5 | 10 | 15 | 30;
  defaultIncrementLakhs: number;
  tradeWindowMinutes?: 0 | 2 | 5 | 10;
  aiManagersBid?: boolean;
  aiDifficulty?: BotDifficulty;
  soloBotCount?: number;
  enableAutoBid?: boolean;
  enableWeaknessAssist?: boolean;
  maxOverseas?: number;
  minSquadSize?: number;
  impactPlayerEnabled?: boolean;
  enable25CrCap: boolean;
  enable15CrCap: boolean;
  enableTwoStarCap: boolean;
  enableFiveStarCap?: boolean;
  maxPlayers25CrPlus: number;
  maxPlayers15CrPlus: number;
  maxTwoStarPlayers: number;
  maxFiveStarPlayers?: number;
  maxSquadSize: number;
  enableRtmCards?: boolean;
  rtmCardsPerTeam?: number;
  botThinkingDelayMs: number;
  commentaryCharacter: CommentaryCharacterMode;
  commentaryLanguage: CommentaryLanguage;
  commentaryIntensity: CommentaryIntensity;
  soundEffectsEnabled: boolean;
  hostCommentaryVolume: number;
  showPlayerStatsDuringBidding?: boolean;
}

export interface LocalAudioPreferences {
  muteAll: boolean;
  showCommentary: boolean;
  commentaryVolume: number;
  sfxVolume: number;
  auctionVolume: number;
  speechSynthesisEnabled: boolean;
  reducedMotion: boolean;
}

export interface AutoBidTarget {
  teamId: string;
  playerId: string;
  maxLakhs: number;
}

export interface BotMemeEvent {
  id: string;
  type: 'overpay' | 'steal' | 'inflator' | 'unsold';
  headline: string;
  caption: string;
  teamCode?: string;
  playerName: string;
  priceLakhs?: number;
  createdAt: number;
}

export interface LobbyChatMessage {
  id: string;
  userId: string;
  username: string;
  teamCode?: string;
  text: string;
  createdAt: number;
}

export interface TradeProposal {
  id: string;
  fromTeamId: string;
  toTeamId: string;
  offerPlayerIds: string[];
  requestPlayerIds: string[];
  offerCashLakhs: number;
  requestCashLakhs: number;
  status: 'pending' | 'accepted' | 'rejected' | 'cancelled';
  reason?: string;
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
  draftOrderTeamIds?: string[];
  draftPickNumber?: number;
  isRecallRound?: boolean;
  recallUsedPlayerIds?: string[];
  tradeDeadlineAt?: number | null;
  latestMeme?: BotMemeEvent | null;
  rtmState?: RtmState | null;
}

export interface RoomMember {
  userId: string;
  username: string;
  teamId: string | null;
  connected: boolean;
  isHost: boolean;
  joinedAt: number;
}

export type BattingAggressionMode = 'steady' | 'balanced' | 'attack';

export interface TeamMatchPlan {
  xiPlayerIds: string[];
  impactSubIds: string[];
  battingAggression: {
    pp: BattingAggressionMode;
    middle: BattingAggressionMode;
    death: BattingAggressionMode;
  };
  bowlingOvers: string[]; // length 20 of playerIds
  confirmed: boolean;
}

export interface BattingScorecardLine {
  playerId: string;
  playerName: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  strikeRate: number;
  dismissal: string;
}

export interface BowlingScorecardLine {
  playerId: string;
  playerName: string;
  overs: string;
  runs: number;
  wickets: number;
  economy: number;
  dots: number;
}

export interface MatchInningsScorecard {
  battingTeamId: string;
  battingTeamCode: string;
  bowlingTeamId: string;
  bowlingTeamCode: string;
  runs: number;
  wickets: number;
  overs: string;
  ballsBowled: number;
  batters: BattingScorecardLine[];
  bowlers: BowlingScorecardLine[];
}

export type MatchStage = 'league' | 'q1' | 'eliminator' | 'q2' | 'final';

export interface SeasonFixture {
  id: string;
  matchNumber: number;
  stage: MatchStage;
  label: string;
  venue: string;
  pitchNote: string;
  homeTeamId: string;
  awayTeamId: string;
  played: boolean;
  winnerTeamId?: string;
  summary?: string;
  innings1?: MatchInningsScorecard;
  innings2?: MatchInningsScorecard;
  playerOfTheMatchId?: string;
  playerOfTheMatchName?: string;
}

export interface MatchPlayerSeasonStats {
  playerId: string;
  playerName: string;
  teamId: string;
  teamCode: string;
  runs: number;
  ballsFaced: number;
  wickets: number;
  runsConceded: number;
  ballsBowled: number;
  matches: number;
}

export interface SeasonState {
  seasonNumber: number;
  fixtures: SeasonFixture[];
  currentFixtureIndex: number;
  plansByTeam: Record<string, TeamMatchPlan>;
  playerStats: Record<string, MatchPlayerSeasonStats>;
  autoSimulateRest: boolean;
  championTeamId?: string | null;
  playoffsGenerated?: boolean;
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
  autoBidTargets?: AutoBidTarget[];
  targetPlayerIdsByUser?: Record<string, string[]>;
  chatMessages?: LobbyChatMessage[];
  trades?: TradeProposal[];
  seasonState?: SeasonState | null;
  sequenceHash?: string;
  createdAt: number;
  updatedAt: number;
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
  recentForm?: ('W' | 'L')[];
  runsFor?: number;
  ballsFor?: number;
  runsAgainst?: number;
  ballsAgainst?: number;
}

export interface FinalAuctionReport {
  leaderboard: TeamStrengthReport[];
  bestOverallWinner: TeamStrengthReport | null;
  hottestFranchise: TeamStrengthReport | null;
  fanPulseLeaderboard: TeamStrengthReport[];
  pointsTable: IplPointsTableRow[];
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
