import type {
  AuctionRoom,
  AuctionSetCode,
  AuctionSettings,
  AuctionState,
  FinalAuctionReport,
  GameFormat,
  IplPointsTableRow,
  Player,
  PlayerCategory,
  PlayerRole,
  PurchaseRecord,
  RoomTeam,
  TeamStrengthReport,
} from '../../shared/types';

export interface GameFormatPreset {
  id: GameFormat;
  label: string;
  tagline: string;
  startingPurseLakhs: number;
  maxSquadSize: number;
  minSquadSize: number;
  maxOverseas: number;
  impactPlayerEnabled: boolean;
}

export const GAME_FORMAT_PRESETS: Record<GameFormat, GameFormatPreset> = {
  mega_auction: {
    id: 'mega_auction',
    label: 'Mega Auction',
    tagline: '₹120 Cr · 25-man squad · 8 OS · Impact Player',
    startingPurseLakhs: 12000,
    maxSquadSize: 25,
    minSquadSize: 18,
    maxOverseas: 8,
    impactPlayerEnabled: true,
  },
  impact_squad: {
    id: 'impact_squad',
    label: 'Impact Squad',
    tagline: '₹90 Cr · 16-man squad · 6 OS · Impact Player',
    startingPurseLakhs: 9000,
    maxSquadSize: 16,
    minSquadSize: 13,
    maxOverseas: 6,
    impactPlayerEnabled: true,
  },
  quick_auction: {
    id: 'quick_auction',
    label: 'Quick Auction',
    tagline: '₹60 Cr · 12-man squad · 5 OS · Fast Rounds',
    startingPurseLakhs: 6000,
    maxSquadSize: 12,
    minSquadSize: 11,
    maxOverseas: 5,
    impactPlayerEnabled: false,
  },
  playing_xi: {
    id: 'playing_xi',
    label: 'Playing XI',
    tagline: '₹90 Cr · Exact 11 picks · Max 4 Overseas',
    startingPurseLakhs: 9000,
    maxSquadSize: 11,
    minSquadSize: 11,
    maxOverseas: 4,
    impactPlayerEnabled: false,
  },
};

export const DEFAULT_AUCTION_SETTINGS: AuctionSettings = {
  gameFormat: 'mega_auction',
  pickMode: 'auction',
  startingPurseLakhs: 12000, // ₹120 Crore
  timerSeconds: 15,
  defaultIncrementLakhs: 20,
  tradeWindowMinutes: 2,
  aiManagersBid: true,
  aiDifficulty: 'medium',
  soloBotCount: 9,
  enableAutoBid: true,
  enableWeaknessAssist: true,
  maxOverseas: 8,
  minSquadSize: 18,
  impactPlayerEnabled: true,
  enable25CrCap: false,
  enable15CrCap: false,
  enableTwoStarCap: false,
  enableFiveStarCap: false,
  maxPlayers25CrPlus: 1,
  maxPlayers15CrPlus: 3,
  maxTwoStarPlayers: 6,
  maxFiveStarPlayers: 2,
  maxSquadSize: 25,
  enableRtmCards: true,
  rtmCardsPerTeam: 2,
  botThinkingDelayMs: 1100,
  commentaryCharacter: 'all',
  commentaryLanguage: 'telugu',
  commentaryIntensity: 'censored',
  soundEffectsEnabled: true,
  hostCommentaryVolume: 0.85,
  showPlayerStatsDuringBidding: true,
};

export const SET_DISPLAY_ORDER: AuctionSetCode[] = [
  'M1',
  'BA1',
  'AL1',
  'WK1',
  'FA1',
  'SP1',
  'UBA',
  'UAL',
  'UWK',
  'UFA',
  'USP',
];

export const SET_LABELS: Record<AuctionSetCode, string> = {
  M1: 'Set 1 · Marquee Players',
  BA1: 'Set 2 · Specialist Batters',
  AL1: 'Set 3 · All-Rounders',
  WK1: 'Set 4 · Wicketkeepers',
  FA1: 'Set 5 · Fast Bowlers',
  SP1: 'Set 6 · Spinners',
  UBA: 'Set 7 · Emerging Batters',
  UAL: 'Set 8 · Emerging All-Rounders',
  UWK: 'Set 9 · Emerging Wicketkeepers',
  UFA: 'Set 10 · Emerging Fast Bowlers',
  USP: 'Set 11 · Emerging Spinners',
};

export function applyFormatPresetToSettings(
  current: AuctionSettings,
  format: GameFormat,
): AuctionSettings {
  const preset = GAME_FORMAT_PRESETS[format] ?? GAME_FORMAT_PRESETS.mega_auction;
  return {
    ...current,
    gameFormat: preset.id,
    startingPurseLakhs: preset.startingPurseLakhs,
    maxSquadSize: preset.maxSquadSize,
    minSquadSize: preset.minSquadSize,
    maxOverseas: preset.maxOverseas,
    impactPlayerEnabled: preset.impactPlayerEnabled,
  };
}

export function isPlayerOverseas(player: Pick<Player, 'country' | 'isOverseas'>): boolean {
  if (typeof player.isOverseas === 'boolean') return player.isOverseas;
  return player.country.trim().toLowerCase() !== 'india';
}

export function formatLakhs(lakhs: number): string {
  const safe = Math.max(0, Math.round(lakhs));
  if (safe >= 100) {
    const cr = safe / 100;
    const formatted = Number.isInteger(cr) ? cr.toFixed(0) : cr.toFixed(2).replace(/0$/, '');
    return `₹${formatted} Cr`;
  }
  return `₹${safe} L`;
}

export function getPlayerFantasyPoints(player: Player): number {
  if (typeof player.fantasyPoints === 'number' && Number.isFinite(player.fantasyPoints)) {
    const val = player.fantasyPoints > 100 ? player.fantasyPoints / 50 : player.fantasyPoints;
    return Math.min(100, Math.max(0, Math.round(val)));
  }
  return Math.min(100, Math.max(20, Math.round(player.overallRating * 0.96)));
}

export function getPlayerFanPulse(player: Player): number {
  if (typeof player.fanPulse === 'number' && Number.isFinite(player.fanPulse)) {
    const val = player.fanPulse > 10 ? player.fanPulse / 10 : player.fanPulse;
    return Number(Math.min(10, Math.max(0, val)).toFixed(1));
  }
  return Number(Math.min(10, Math.max(3.0, (player.overallRating * 0.95) / 10)).toFixed(1));
}

export function getPlayerFanPulseLabel(fanPulse: number, fallback?: string): string {
  if (fallback) return fallback;
  const score = fanPulse > 10 ? fanPulse / 10 : fanPulse;
  if (score >= 9.0) return 'Fan Favorite';
  if (score >= 8.3) return 'Clutch Icon';
  if (score >= 7.5) return 'Crowd Puller';
  if (score >= 6.5) return 'Cult Hero';
  if (score >= 5.5) return 'Rising Spark';
  return 'Dark Horse';
}

export function getPlayerFairValueLakhs(player: Player): number {
  if (typeof player.fairPriceCr === 'number' && Number.isFinite(player.fairPriceCr) && player.fairPriceCr > 0) {
    return Math.max(player.basePriceLakhs, Math.round(player.fairPriceCr * 100));
  }
  const fp = getPlayerFantasyPoints(player);
  const tierBonus = Math.max(0, player.overallRating - 72) * 18;
  return Math.max(player.basePriceLakhs, Math.round(fp * 6.8 + tierBonus));
}

export function computeSequenceHash(players: Pick<Player, 'id'>[]): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < players.length; i++) {
    const str = players[i].id;
    for (let j = 0; j < str.length; j++) {
      hash ^= str.charCodeAt(j);
      hash = Math.imul(hash, 0x01000193);
    }
    hash ^= 0x2c;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function fisherYatesInPlace<T>(items: T[], rng: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

function cryptoFallbackRng(): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buf);
    return buf[0] / 0x100000000;
  }
  return Math.random();
}

export function buildNonRepeatingAuctionSequence(
  players: Player[],
  previousHashes: string[] = [],
  rng?: () => number,
): { players: Player[]; sequenceHash: string } {
  const rand = rng ?? cryptoFallbackRng;
  const blocked = new Set(previousHashes.filter(Boolean));

  let ordered: Player[] = [];
  let hash = '';

  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate = [...players];
    fisherYatesInPlace(candidate, rand);
    hash = computeSequenceHash(candidate);
    ordered = candidate;
    if (!blocked.has(hash)) break;
  }

  if (blocked.has(hash) && ordered.length >= 2) {
    const tmp = ordered[0];
    ordered[0] = ordered[1];
    ordered[1] = tmp;
    hash = computeSequenceHash(ordered);
  }

  return { players: ordered, sequenceHash: hash };
}

export function getTeamRestrictionCounts(
  teamId: string,
  purchases: PurchaseRecord[],
): {
  players25CrPlus: number;
  players15CrPlus: number;
  twoStarPlayers: number;
  fiveStarPlayers: number;
  overseasCount: number;
  squadCount: number;
} {
  let players25CrPlus = 0;
  let players15CrPlus = 0;
  let twoStarPlayers = 0;
  let fiveStarPlayers = 0;
  let overseasCount = 0;
  let squadCount = 0;

  for (const p of purchases) {
    if (p.teamId !== teamId) continue;
    squadCount += 1;
    if (p.priceLakhs >= 2500) players25CrPlus += 1;
    if (p.priceLakhs >= 1500) players15CrPlus += 1;
    if (p.player.starRating === 2) twoStarPlayers += 1;
    if (p.player.starRating === 5) fiveStarPlayers += 1;
    if (isPlayerOverseas(p.player)) overseasCount += 1;
  }

  return {
    players25CrPlus,
    players15CrPlus,
    twoStarPlayers,
    fiveStarPlayers,
    overseasCount,
    squadCount,
  };
}

export function getMinReserveLakhsForTeam(
  squadCount: number,
  settings: AuctionSettings,
): number {
  const minSquad = settings.minSquadSize ?? 11;
  const remainingSlotsAfterThis = Math.max(0, minSquad - squadCount - 1);
  return remainingSlotsAfterThis * 30;
}

export interface BidIncrementRules {
  minStep: number;
  quickSteps: number[];
  allowedSteps: number[];
}

export function getBidIncrementRules(
  _basePriceLakhs: number,
  currentBidLakhs: number,
  _isRecallRound = false,
): BidIncrementRules {
  if (currentBidLakhs < 100) {
    return { minStep: 5, quickSteps: [5], allowedSteps: [5] };
  }
  if (currentBidLakhs < 200) {
    return { minStep: 10, quickSteps: [10], allowedSteps: [10] };
  }
  return { minStep: 20, quickSteps: [20], allowedSteps: [20] };
}

export interface BidValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateBid(params: {
  team: RoomTeam | undefined;
  player: Player | null;
  bidAmountLakhs: number;
  auctionState: AuctionState;
  settings: AuctionSettings;
  purchases: PurchaseRecord[];
}): BidValidationResult {
  const { team, player, bidAmountLakhs, auctionState, settings, purchases } = params;

  if (auctionState.status !== 'live' && auctionState.status !== 'recall') {
    return { valid: false, reason: 'Auction is not currently live.' };
  }
  if (
    !player ||
    auctionState.phase === 'sold' ||
    auctionState.phase === 'unsold' ||
    auctionState.phase === 'rtm_pending'
  ) {
    return { valid: false, reason: 'No active player is open for bidding right now.' };
  }
  if (!team) {
    return { valid: false, reason: 'Team not found in this auction room.' };
  }
  if (team.ownerType === 'empty') {
    return { valid: false, reason: 'Unassigned franchises cannot place bids.' };
  }
  if (!Number.isInteger(bidAmountLakhs) || bidAmountLakhs <= 0) {
    return { valid: false, reason: 'Bid amount must be a positive whole number in lakhs.' };
  }
  if (auctionState.highestBidderTeamId === team.id) {
    return { valid: false, reason: `${team.code} already holds the highest bid.` };
  }

  const minOpenPrice = auctionState.isRecallRound
    ? Math.max(15, Math.round(player.basePriceLakhs / 2))
    : player.basePriceLakhs;

  const hasHighest = auctionState.highestBidderTeamId !== null;
  const stepRules = getBidIncrementRules(
    player.basePriceLakhs,
    hasHighest ? auctionState.currentBidLakhs : minOpenPrice,
    auctionState.isRecallRound,
  );

  const minRequired = hasHighest
    ? auctionState.currentBidLakhs + stepRules.minStep
    : minOpenPrice;

  if (bidAmountLakhs < minRequired) {
    return {
      valid: false,
      reason: `Minimum valid bid is ${formatLakhs(minRequired)}.`,
    };
  }

  if (hasHighest) {
    const jump = bidAmountLakhs - auctionState.currentBidLakhs;
    if (!stepRules.allowedSteps.includes(jump)) {
      return {
        valid: false,
        reason: `Fixed bid steps only (${stepRules.quickSteps.map((s) => `+${formatLakhs(s).replace('₹', '')}`).join(' / ')}). Custom bids are disabled.`,
      };
    }
  } else if (
    bidAmountLakhs !== minOpenPrice &&
    !stepRules.allowedSteps.includes(bidAmountLakhs - minOpenPrice)
  ) {
    return {
      valid: false,
      reason: `Opening bid must be ${formatLakhs(minOpenPrice)} or a fixed step above base price.`,
    };
  }

  if (bidAmountLakhs > team.purseLakhs) {
    return {
      valid: false,
      reason: `Insufficient purse! ${team.name} only has ${formatLakhs(team.purseLakhs)} remaining.`,
    };
  }

  const counts = getTeamRestrictionCounts(team.id, purchases);

  if (counts.squadCount >= settings.maxSquadSize) {
    return {
      valid: false,
      reason: `Squad full! Maximum ${settings.maxSquadSize} players allowed per team.`,
    };
  }

  const maxOverseas = settings.maxOverseas ?? 8;
  if (isPlayerOverseas(player) && counts.overseasCount >= maxOverseas) {
    return {
      valid: false,
      reason: `Overseas cap reached! Max ${maxOverseas} overseas players allowed in this format.`,
    };
  }

  const reserveLakhs = getMinReserveLakhsForTeam(counts.squadCount, settings);
  if (team.purseLakhs - bidAmountLakhs < reserveLakhs) {
    return {
      valid: false,
      reason: `Must keep at least ${formatLakhs(reserveLakhs)} to fill remaining minimum squad slots.`,
    };
  }

  if (
    settings.enable25CrCap === true &&
    bidAmountLakhs >= 2500 &&
    counts.players25CrPlus >= settings.maxPlayers25CrPlus
  ) {
    return {
      valid: false,
      reason: `Restriction: Max ${settings.maxPlayers25CrPlus} player(s) allowed at ₹25 Cr+ (${team.code} already reached limit).`,
    };
  }

  if (
    settings.enable15CrCap === true &&
    bidAmountLakhs >= 1500 &&
    counts.players15CrPlus >= settings.maxPlayers15CrPlus
  ) {
    return {
      valid: false,
      reason: `Restriction: Max ${settings.maxPlayers15CrPlus} players allowed at ₹15 Cr+ (${team.code} already reached limit).`,
    };
  }

  return { valid: true };
}

export function canTeamAffordPrice(params: {
  team: RoomTeam | undefined;
  player: Player | null;
  priceLakhs: number;
  settings: AuctionSettings;
  purchases: PurchaseRecord[];
}): BidValidationResult {
  const { team, player, priceLakhs, settings, purchases } = params;

  if (!player) {
    return { valid: false, reason: 'No active player selected.' };
  }
  if (!team) {
    return { valid: false, reason: 'Team not found.' };
  }
  if (team.ownerType === 'empty') {
    return { valid: false, reason: 'Unassigned franchises cannot acquire players.' };
  }
  if (!Number.isInteger(priceLakhs) || priceLakhs <= 0) {
    return { valid: false, reason: 'Price must be a positive whole number in lakhs.' };
  }
  if (priceLakhs > team.purseLakhs) {
    return {
      valid: false,
      reason: `Insufficient purse (${formatLakhs(team.purseLakhs)} left).`,
    };
  }

  const counts = getTeamRestrictionCounts(team.id, purchases);
  if (counts.squadCount >= settings.maxSquadSize) {
    return {
      valid: false,
      reason: `Squad full! Maximum ${settings.maxSquadSize} players allowed.`,
    };
  }

  const maxOverseas = settings.maxOverseas ?? 8;
  if (isPlayerOverseas(player) && counts.overseasCount >= maxOverseas) {
    return {
      valid: false,
      reason: `Overseas cap reached (${maxOverseas} max).`,
    };
  }

  const reserveLakhs = getMinReserveLakhsForTeam(counts.squadCount, settings);
  if (team.purseLakhs - priceLakhs < reserveLakhs) {
    return {
      valid: false,
      reason: `Must keep ${formatLakhs(reserveLakhs)} in reserve for remaining squad slots.`,
    };
  }

  if (
    settings.enable25CrCap === true &&
    priceLakhs >= 2500 &&
    counts.players25CrPlus >= settings.maxPlayers25CrPlus
  ) {
    return {
      valid: false,
      reason: `Max ${settings.maxPlayers25CrPlus} player(s) allowed at ₹25 Cr+.`,
    };
  }

  if (
    settings.enable15CrCap === true &&
    priceLakhs >= 1500 &&
    counts.players15CrPlus >= settings.maxPlayers15CrPlus
  ) {
    return {
      valid: false,
      reason: `Max ${settings.maxPlayers15CrPlus} players allowed at ₹15 Cr+.`,
    };
  }

  return { valid: true };
}

export function findEligibleRtmTeam(params: {
  player: Player | null;
  winnerTeamId: string | null;
  matchedBidLakhs: number;
  teams: RoomTeam[];
  settings: AuctionSettings;
  purchases: PurchaseRecord[];
}): RoomTeam | null {
  const { player, winnerTeamId, matchedBidLakhs, teams, settings, purchases } = params;
  if (settings.enableRtmCards === false) return null;
  if (!player || !winnerTeamId || matchedBidLakhs <= 0) return null;

  const formerTeamId = player.previousTeamId;
  if (!formerTeamId || formerTeamId === winnerTeamId) return null;

  const formerTeam = teams.find(
    (t) =>
      t.id === formerTeamId ||
      (player.previousTeamCode && t.code === player.previousTeamCode),
  );
  if (!formerTeam) return null;
  if (formerTeam.id === winnerTeamId || formerTeam.ownerType === 'empty') return null;
  if ((formerTeam.rtmCardsLeft ?? 0) <= 0) return null;

  const check = canTeamAffordPrice({
    team: formerTeam,
    player,
    priceLakhs: matchedBidLakhs,
    settings,
    purchases,
  });
  if (!check.valid) return null;

  return formerTeam;
}

export interface TradeReadinessResult {
  ready: boolean;
  required: number;
  incompleteTeams: Array<{
    teamId: string;
    teamCode: string;
    have: number;
    required: number;
  }>;
}

export function getTradeReadiness(
  room: Pick<AuctionRoom, 'teams' | 'purchases' | 'settings'>,
): TradeReadinessResult {
  const formatPreset = GAME_FORMAT_PRESETS[room.settings.gameFormat ?? 'mega_auction'];
  const required = room.settings.minSquadSize ?? formatPreset?.minSquadSize ?? 11;
  const activeTeams = room.teams.filter((t) => t.ownerType !== 'empty');

  if (activeTeams.length === 0) {
    return { ready: false, required, incompleteTeams: [] };
  }

  const countsByTeam = new Map<string, number>();
  for (const purchase of room.purchases) {
    countsByTeam.set(purchase.teamId, (countsByTeam.get(purchase.teamId) ?? 0) + 1);
  }

  const incompleteTeams: TradeReadinessResult['incompleteTeams'] = [];
  for (const team of activeTeams) {
    const have = countsByTeam.get(team.id) ?? 0;
    if (have < required) {
      incompleteTeams.push({
        teamId: team.id,
        teamCode: team.code,
        have,
        required,
      });
    }
  }

  return {
    ready: incompleteTeams.length === 0,
    required,
    incompleteTeams,
  };
}

export interface WeaknessSlot {
  key: 'openers' | 'middle' | 'keeper' | 'finisher' | 'new_ball' | 'mid_overs' | 'death';
  label: string;
  have: number;
  target: number;
}

export interface TeamWeaknessReport {
  slots: WeaknessSlot[];
  missingLabels: string[];
  totalHave: number;
  totalTarget: number;
  needsText: string;
}

export function computeTeamWeakness(
  teamId: string,
  purchases: PurchaseRecord[],
): TeamWeaknessReport {
  const squad = purchases.filter((p) => p.teamId === teamId).map((p) => p.player);

  let openers = 0;
  let middle = 0;
  let keeper = 0;
  let finisher = 0;
  let newBall = 0;
  let midOvers = 0;
  let death = 0;

  for (const p of squad) {
    const batPhase =
      p.primaryBatPhase ||
      (p.position === 'Opener'
        ? 'Opener'
        : p.position === 'Lower-order'
          ? 'Finisher'
          : 'Middle Order');

    if (p.role === 'Wicketkeeper') {
      keeper += 1;
    }
    if (p.role !== 'Bowler') {
      if (batPhase === 'Opener') openers += 1;
      else if (batPhase === 'Finisher') finisher += 1;
      else middle += 1;
    }

    if (p.role === 'Bowler' || p.role === 'All-Rounder') {
      const bowlPhase =
        p.primaryBowlPhase ||
        (p.bowlingDiscipline === 'Spin'
          ? 'Middle'
          : p.overallRating >= 84
            ? 'Death'
            : 'Powerplay');
      if (bowlPhase === 'Powerplay') newBall += 1;
      else if (bowlPhase === 'Death') death += 1;
      else midOvers += 1;
    }
  }

  const slots: WeaknessSlot[] = [
    { key: 'openers', label: 'Openers', have: openers, target: 2 },
    { key: 'middle', label: 'Middle order', have: middle, target: 2 },
    { key: 'keeper', label: 'Keeper', have: keeper, target: 1 },
    { key: 'finisher', label: 'Finisher', have: finisher, target: 1 },
    { key: 'new_ball', label: 'New ball', have: newBall, target: 2 },
    { key: 'mid_overs', label: 'Mid overs', have: midOvers, target: 2 },
    { key: 'death', label: 'Death', have: death, target: 2 },
  ];

  const missingLabels = slots.filter((s) => s.have < s.target).map((s) => s.label);
  const totalHave = slots.reduce((s, x) => s + Math.min(x.have, x.target), 0);
  const totalTarget = slots.reduce((s, x) => s + x.target, 0);

  return {
    slots,
    missingLabels,
    totalHave,
    totalTarget,
    needsText: missingLabels.length > 0 ? missingLabels.join(', ') : 'Balanced XI core covered',
  };
}

export function computeContextualAuctionTip(
  team: RoomTeam | undefined,
  purchases: PurchaseRecord[],
  auctionState: AuctionState,
  settings: AuctionSettings,
): { title: string; body: string; tone: 'gold' | 'warn' | 'good' } | null {
  if (!team) return null;
  const counts = getTeamRestrictionCounts(team.id, purchases);
  const minSquad = settings.minSquadSize ?? 11;
  const neededPlayers = Math.max(0, minSquad - counts.squadCount);
  const reserve = neededPlayers * 30;
  const weakness = computeTeamWeakness(team.id, purchases);
  const player = auctionState.currentPlayer;

  if (neededPlayers > 0 && team.purseLakhs - reserve < 600) {
    return {
      title: 'RUNNING LOW',
      body: `You still need ${neededPlayers} more players and only have ${formatLakhs(team.purseLakhs)} left. Stick near base price bids.`,
      tone: 'warn',
    };
  }

  if (player && weakness.slots.find((s) => s.key === 'keeper' && s.have === 0) && player.role === 'Wicketkeeper') {
    return {
      title: 'KEEPER TARGET',
      body: `${team.code} has no Wicketkeeper yet. ${player.name} fills a mandatory XI slot.`,
      tone: 'gold',
    };
  }

  const maxOs = settings.maxOverseas ?? 8;
  if (player && isPlayerOverseas(player) && counts.overseasCount >= maxOs - 1) {
    return {
      title: 'OVERSEAS CAP WATCH',
      body: `${team.code} has ${counts.overseasCount}/${maxOs} overseas slots filled. Save remaining slots carefully.`,
      tone: 'warn',
    };
  }

  const minSpend = Math.round(team.startingPurseLakhs * 0.75);
  const spent = team.startingPurseLakhs - team.purseLakhs;
  if (counts.squadCount >= minSquad - 3 && spent < minSpend * 0.6) {
    return {
      title: 'SPEND FLOOR ALERT',
      body: `IPL rules target 75% spend (${formatLakhs(minSpend)}). You have ${formatLakhs(team.purseLakhs)} to deploy on upgrades.`,
      tone: 'gold',
    };
  }

  if (weakness.missingLabels.length > 0) {
    return {
      title: 'SQUAD NEEDS',
      body: `Priority gaps for ${team.code}: ${weakness.missingLabels.slice(0, 3).join(', ')}.`,
      tone: 'good',
    };
  }

  return null;
}

export function computeTeamStrength(
  team: RoomTeam,
  allPurchases: PurchaseRecord[],
): TeamStrengthReport {
  const teamPurchases = allPurchases.filter((p) => p.teamId === team.id);
  const totalSpentLakhs = teamPurchases.reduce((acc, p) => acc + p.priceLakhs, 0);

  const starCounts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let overallSum = 0;
  let batterCount = 0;
  let bowlerCount = 0;
  let allRounderCount = 0;
  let wkCount = 0;
  let totalFantasyPoints = 0;
  let totalFanPulse = 0;

  for (const p of teamPurchases) {
    const s = p.player.starRating;
    starCounts[s] = (starCounts[s] || 0) + 1;
    overallSum += p.player.overallRating;
    totalFantasyPoints += getPlayerFantasyPoints(p.player);
    totalFanPulse += getPlayerFanPulse(p.player);

    if (p.player.role === 'Batter') batterCount += 1;
    else if (p.player.role === 'Bowler') bowlerCount += 1;
    else if (p.player.role === 'All-Rounder') allRounderCount += 1;
    else if (p.player.role === 'Wicketkeeper') wkCount += 1;
  }

  const count = teamPurchases.length;
  if (count === 0) {
    return {
      teamId: team.id,
      teamCode: team.code,
      teamName: team.name,
      primaryColor: team.primaryColor,
      ownerType: team.ownerType,
      ownerName: team.ownerName,
      botPersonality: team.botProfile?.personality,
      squadCount: 0,
      totalSpentLakhs: 0,
      remainingPurseLakhs: team.purseLakhs,
      battingStrength: 0,
      bowlingStrength: 0,
      allRounderBalance: 0,
      squadDepth: 0,
      budgetEfficiency: 0,
      playerQuality: 0,
      simulatedScore: 0,
      totalFantasyPoints: 0,
      avgFantasyPoints: 0,
      totalFanPulse: 0,
      avgFanPulse: 0,
      squadBalanceScore: 0,
      purseEfficiencyScore: 0,
      compositeScore: 0,
      starCounts,
      purchases: [],
    };
  }

  const topBatters = [...teamPurchases]
    .sort((a, b) => b.player.battingRating - a.player.battingRating)
    .slice(0, 6);
  const topBowlers = [...teamPurchases]
    .sort((a, b) => b.player.bowlingRating - a.player.bowlingRating)
    .slice(0, 5);

  const battingStrength = Math.round(
    topBatters.reduce((s, p) => s + p.player.battingRating, 0) / Math.max(1, topBatters.length),
  );
  const bowlingStrength = Math.round(
    topBowlers.reduce((s, p) => s + p.player.bowlingRating, 0) / Math.max(1, topBowlers.length),
  );

  const batCoverage = Math.min(25, Math.round((batterCount / 3) * 25));
  const bowlCoverage = Math.min(25, Math.round((bowlerCount / 3) * 25));
  const arCoverage = Math.min(20, Math.round((allRounderCount / 2) * 20));
  const wkCoverage = wkCount >= 1 ? 15 : 0;
  const depthCoverage = Math.min(15, Math.round((count / 11) * 15));
  const squadBalanceScore = Math.min(
    100,
    batCoverage + bowlCoverage + arCoverage + wkCoverage + depthCoverage,
  );

  const allRounderBalance = Math.min(
    100,
    Math.round(allRounderCount * 20 + wkCount * 18 + Math.min(count, 11) * 3.5),
  );
  const squadDepth = Math.min(100, Math.round((count / 15) * 100));
  const playerQuality = Math.round(overallSum / count);
  const avgFantasyPoints = Math.round(totalFantasyPoints / count);
  const avgFanPulse = Number((totalFanPulse / count).toFixed(1));
  totalFanPulse = Number(totalFanPulse.toFixed(1));

  const fantasyPer100Lakhs = totalFantasyPoints / Math.max(1, totalSpentLakhs / 100);
  const cushionBonus = Math.min(18, Math.round((team.purseLakhs / Math.max(1, team.startingPurseLakhs)) * 22));
  const purseEfficiencyScore = Math.max(
    15,
    Math.min(100, Math.round(fantasyPer100Lakhs * 5.2 + cushionBonus)),
  );
  const budgetEfficiency = purseEfficiencyScore;

  const fantasyComponent = Math.min(
    100,
    Math.round((totalFantasyPoints / 1350) * 65 + (avgFantasyPoints / 90) * 35),
  );
  const compositeScore = Math.round(
    fantasyComponent * 0.5 + squadBalanceScore * 0.3 + purseEfficiencyScore * 0.2,
  );

  return {
    teamId: team.id,
    teamCode: team.code,
    teamName: team.name,
    primaryColor: team.primaryColor,
    ownerType: team.ownerType,
    ownerName: team.ownerName,
    botPersonality: team.botProfile?.personality,
    squadCount: count,
    totalSpentLakhs,
    remainingPurseLakhs: team.purseLakhs,
    battingStrength,
    bowlingStrength,
    allRounderBalance,
    squadDepth,
    budgetEfficiency,
    playerQuality,
    simulatedScore: compositeScore,
    totalFantasyPoints,
    avgFantasyPoints,
    totalFanPulse,
    avgFanPulse,
    squadBalanceScore,
    purseEfficiencyScore,
    compositeScore,
    starCounts,
    purchases: teamPurchases,
  };
}

function simulatePointsTable(reports: TeamStrengthReport[]): IplPointsTableRow[] {
  const n = reports.length;
  if (n === 0) return [];

  const powerByTeam = reports.map((r) => {
    if (r.squadCount === 0) return 0;
    return (
      r.compositeScore * 0.55 +
      r.battingStrength * 0.2 +
      r.bowlingStrength * 0.2 +
      r.squadBalanceScore * 0.05
    );
  });

  const activePowers = powerByTeam.filter((p) => p > 0);
  const avgPower =
    activePowers.length > 0
      ? activePowers.reduce((a, b) => a + b, 0) / activePowers.length
      : 50;

  const rawWins = reports.map((r, i) => {
    if (r.squadCount === 0) return 0;
    let expected = 0;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const diff = (powerByTeam[i] - powerByTeam[j]) / 12;
      const winProb = 1 / (1 + Math.exp(-diff));
      expected += winProb;
    }
    return (expected / Math.max(1, n - 1)) * 14;
  });

  const totalRaw = rawWins.reduce((a, b) => a + b, 0);
  const targetTotalWins = Math.round((n * 14) / 2);
  const scale = totalRaw > 0 ? targetTotalWins / totalRaw : 1;

  const integerWins = rawWins.map((w, idx) =>
    reports[idx].squadCount === 0 ? 0 : Math.min(13, Math.max(1, Math.round(w * scale))),
  );

  if (activePowers.length >= 2) {
    let sumWins = integerWins.reduce((a, b) => a + b, 0);
    const rankedIdx = reports
      .map((_, i) => i)
      .filter((i) => reports[i].squadCount > 0)
      .sort((a, b) => powerByTeam[b] - powerByTeam[a]);

    let guard = 0;
    while (sumWins !== targetTotalWins && guard < 40 && rankedIdx.length > 0) {
      guard += 1;
      if (sumWins < targetTotalWins) {
        for (const idx of rankedIdx) {
          if (integerWins[idx] < 13) {
            integerWins[idx] += 1;
            sumWins += 1;
            if (sumWins === targetTotalWins) break;
          }
        }
      } else {
        for (let k = rankedIdx.length - 1; k >= 0; k--) {
          const idx = rankedIdx[k];
          if (integerWins[idx] > 1) {
            integerWins[idx] -= 1;
            sumWins -= 1;
            if (sumWins === targetTotalWins) break;
          }
        }
      }
    }
  }

  const rows: IplPointsTableRow[] = reports.map((r, i) => {
    const hasSquad = r.squadCount > 0;
    const won = hasSquad ? integerWins[i] : 0;
    const played = hasSquad ? 14 : 0;
    const lost = hasSquad ? played - won : 0;
    const delta = !hasSquad ? 0 : (powerByTeam[i] - avgPower) * 0.045;
    const netRunRate = Number(Math.max(-2.4, Math.min(2.4, delta)).toFixed(3));
    return {
      position: 0,
      teamId: r.teamId,
      teamCode: r.teamCode,
      teamName: r.teamName,
      primaryColor: r.primaryColor,
      played,
      won,
      lost,
      points: won * 2,
      netRunRate,
      fantasyScore: r.totalFantasyPoints,
      fanPulse: r.totalFanPulse,
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.netRunRate !== a.netRunRate) return b.netRunRate - a.netRunRate;
    return b.fantasyScore - a.fantasyScore;
  });

  return rows.map((row, idx) => ({ ...row, position: idx + 1 }));
}

export function computeFinalAwards(
  teams: RoomTeam[],
  purchases: PurchaseRecord[],
  unsoldPlayers: Player[],
): FinalAuctionReport {
  const reports = teams.map((t) => computeTeamStrength(t, purchases));
  const leaderboard = [...reports].sort((a, b) => {
    if (b.compositeScore !== a.compositeScore) return b.compositeScore - a.compositeScore;
    if (b.totalFantasyPoints !== a.totalFantasyPoints) return b.totalFantasyPoints - a.totalFantasyPoints;
    return b.remainingPurseLakhs - a.remainingPurseLakhs;
  });

  const activeTeams = leaderboard.filter((r) => r.squadCount > 0);
  const bestOverallWinner = activeTeams[0] ?? null;

  const fanPulseLeaderboard = [...reports].sort((a, b) => {
    if (b.totalFanPulse !== a.totalFanPulse) return b.totalFanPulse - a.totalFanPulse;
    return b.avgFanPulse - a.avgFanPulse;
  });
  const hottestFranchise = fanPulseLeaderboard.find((r) => r.squadCount > 0) ?? null;

  const highestFantasySquad =
    [...activeTeams].sort((a, b) => b.totalFantasyPoints - a.totalFantasyPoints)[0] ?? null;
  const hottestFanPulseSquad = hottestFranchise;

  const pointsTable = simulatePointsTable(reports);

  const sortedByPriceDesc = [...purchases].sort((a, b) => b.priceLakhs - a.priceLakhs);
  const mostExpensivePurchase = sortedByPriceDesc[0] ?? null;
  const cheapestPurchase = sortedByPriceDesc[sortedByPriceDesc.length - 1] ?? null;

  let bestValuePurchase: { purchase: PurchaseRecord; valueRatio: number } | null = null;
  let biggestSteal: { purchase: PurchaseRecord; fantasyValueScore: number } | null = null;
  let worstOverpay: { purchase: PurchaseRecord; overpayLakhs: number } | null = null;

  for (const p of purchases) {
    const ratio = Number(((p.player.overallRating * 100) / Math.max(20, p.priceLakhs)).toFixed(2));
    if (!bestValuePurchase || ratio > bestValuePurchase.valueRatio) {
      bestValuePurchase = { purchase: p, valueRatio: ratio };
    }

    const fp = getPlayerFantasyPoints(p.player);
    const fantasyValueScore = Math.round((fp * 100) / Math.max(30, p.priceLakhs));
    if (!biggestSteal || fantasyValueScore > biggestSteal.fantasyValueScore) {
      biggestSteal = { purchase: p, fantasyValueScore };
    }

    const fairValueLakhs = getPlayerFairValueLakhs(p.player);
    const overpayLakhs = Math.round(p.priceLakhs - fairValueLakhs);
    if (!worstOverpay || overpayLakhs > worstOverpay.overpayLakhs) {
      worstOverpay = { purchase: p, overpayLakhs };
    }
  }

  const mostExpensiveUnsold =
    [...unsoldPlayers].sort((a, b) => b.basePriceLakhs - a.basePriceLakhs)[0] ?? null;

  let biggestOverpayer: { teamName: string; teamCode: string; overpayLakhs: number } | null = null;
  for (const r of reports) {
    if (r.squadCount === 0) continue;
    const expectedLakhs = r.purchases.reduce(
      (sum, p) => sum + getPlayerFairValueLakhs(p.player),
      0,
    );
    const overpayLakhs = Math.round(r.totalSpentLakhs - expectedLakhs);
    if (!biggestOverpayer || overpayLakhs > biggestOverpayer.overpayLakhs) {
      biggestOverpayer = { teamName: r.teamName, teamCode: r.teamCode, overpayLakhs };
    }
  }

  const mostDisciplinedTeam =
    [...activeTeams].sort((a, b) => b.budgetEfficiency - a.budgetEfficiency)[0] ?? null;
  const mostBankruptTeam =
    [...activeTeams].sort((a, b) => a.remainingPurseLakhs - b.remainingPurseLakhs)[0] ?? null;

  const botReports = reports.filter((r) => r.ownerType === 'bot');
  const activeBotReports = botReports.filter((r) => r.squadCount > 0);
  const humanReports = reports.filter((r) => r.ownerType === 'human');

  const botAwards: FinalAuctionReport['botAwards'] = [];
  if (activeBotReports.length > 0) {
    const topBot = [...activeBotReports].sort((a, b) => b.compositeScore - a.compositeScore)[0];
    if (topBot) {
      botAwards.push({
        title: 'Apex Bot Strategist',
        teamName: topBot.teamName,
        personality: topBot.botPersonality || 'bot',
        reason: `Composite score ${topBot.compositeScore}/100 with ${topBot.totalFantasyPoints.toLocaleString()} Fantasy Pts.`,
      });
    }
    const spenderBot = [...activeBotReports].sort((a, b) => b.totalSpentLakhs - a.totalSpentLakhs)[0];
    if (spenderBot) {
      botAwards.push({
        title: 'Biggest Bot Spender',
        teamName: spenderBot.teamName,
        personality: spenderBot.botPersonality || 'bot',
        reason: `Spent ${formatLakhs(spenderBot.totalSpentLakhs)} across ${spenderBot.squadCount} signings.`,
      });
    }
    const frugalBot = [...activeBotReports].sort(
      (a, b) => b.budgetEfficiency - a.budgetEfficiency,
    )[0];
    if (frugalBot) {
      botAwards.push({
        title: 'Smartest Bargain Bot',
        teamName: frugalBot.teamName,
        personality: frugalBot.botPersonality || 'bot',
        reason: `Achieved ${frugalBot.budgetEfficiency}/100 purse efficiency.`,
      });
    }
  }

  const humanAvgScore =
    humanReports.length > 0
      ? Math.round(humanReports.reduce((s, r) => s + r.compositeScore, 0) / humanReports.length)
      : 0;
  const botAvgScore =
    botReports.length > 0
      ? Math.round(botReports.reduce((s, r) => s + r.compositeScore, 0) / botReports.length)
      : 0;

  return {
    leaderboard,
    bestOverallWinner,
    hottestFranchise,
    fanPulseLeaderboard,
    pointsTable,
    biggestSteal,
    worstOverpay,
    highestFantasySquad,
    hottestFanPulseSquad,
    mostExpensivePurchase,
    cheapestPurchase,
    bestValuePurchase,
    mostExpensiveUnsold,
    biggestOverpayer,
    mostDisciplinedTeam,
    mostBankruptTeam,
    botAwards,
    humanVsBot: {
      humanAvgScore,
      botAvgScore,
      humanCount: humanReports.length,
      botCount: botReports.length,
      winnerType:
        humanAvgScore > botAvgScore ? 'human' : botAvgScore > humanAvgScore ? 'bot' : 'tie',
    },
  };
}

export const CSV_TEMPLATE = [
  'name,country,age,role,battingStyle,bowlingStyle,category,starRating,basePriceLakhs,battingRating,bowlingRating,overallRating',
  'Sample Batter,India,26,Batter,Right-hand Bat,Right-arm Offbreak,Elite,5,200,92,35,90',
  'Sample Bowler,Australia,28,Bowler,Left-hand Bat,Left-arm Fast,Premium,4,100,32,88,85',
  'Sample All-Rounder,India,22,All-Rounder,Right-hand Bat,Right-arm Medium,Base,2,50,74,72,74',
].join('\n');

const VALID_ROLES: PlayerRole[] = ['Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper'];
const VALID_CATEGORIES: PlayerCategory[] = ['Elite', 'Premium', 'Base'];

function normalizeRoleLabel(raw: string): PlayerRole {
  const clean = raw.trim().toLowerCase();
  if (clean === 'all-rounder' || clean === 'all rounder') return 'All-Rounder';
  if (clean === 'wicket-keeper' || clean === 'wicketkeeper') return 'Wicketkeeper';
  if (clean === 'bowler') return 'Bowler';
  if (clean === 'batter') return 'Batter';
  return VALID_ROLES.includes(raw as PlayerRole) ? (raw as PlayerRole) : 'Batter';
}

function parseBasePriceStr(raw: string): number {
  const clean = raw.trim().toLowerCase();
  if (clean.includes('cr')) {
    const num = parseFloat(clean);
    return Number.isFinite(num) ? Math.max(30, Math.round(num * 100)) : 100;
  }
  const num = parseFloat(clean);
  return Number.isFinite(num) ? Math.max(30, Math.round(num)) : 50;
}

export function parsePlayersCsv(csvText: string): { players: Player[]; errors: string[] } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { players: [], errors: ['CSV must include a header row and at least one player row.'] };
  }

  const headers = lines[0].split(',').map((h) => h.trim());
  const isRichIplSchema = headers.some((h) => h.toLowerCase() === 'player name' || h.toLowerCase() === 't20_matches');
  const players: Player[] = [];
  const errors: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim());
    if (cols.length < 6) {
      errors.push(`Row ${i + 1}: Not enough columns.`);
      continue;
    }

    const row: Record<string, string> = {};
    headers.forEach((h, idx) => {
      row[h] = cols[idx] ?? '';
    });

    if (isRichIplSchema) {
      const name = row['player name'] || cols[0];
      if (!name) {
        errors.push(`Row ${i + 1}: Player name is required.`);
        continue;
      }
      const country = row.country || 'India';
      const role = normalizeRoleLabel(row.role || 'Batter');
      const battingStyle = row['batting style'] ? `${row['batting style']} Bat` : 'Right-hand Bat';
      const bowlingStyle = row['bowling-style'] || (role === 'Wicketkeeper' ? 'Wicketkeeper' : 'Right-arm');
      const basePriceLakhs = parseBasePriceStr(row.baseprice || '50 Lakh');
      const position = row.position || 'Middle-order';
      const matches = Number(row.t20_matches) || 0;
      const runs = Number(row.t20_runs) || 0;
      const battingAvg = Number(row.t20_bat_avg) || 0;
      const strikeRate = Number(row.t20_strike_rate) || 0;
      const wickets = Number(row.t20_wickets) || 0;
      const economy = Number(row.t20_economy) || 0;
      const rating = Math.min(99, Math.max(55, Math.round(Number(row.rating) || 76)));
      const starRating = (rating >= 92 ? 5 : rating >= 84 ? 4 : rating >= 76 ? 3 : rating >= 68 ? 2 : 1) as 1 | 2 | 3 | 4 | 5;
      const category: PlayerCategory = starRating >= 4 ? 'Elite' : starRating === 3 ? 'Premium' : 'Base';
      const fantasyPoints = Math.min(
        100,
        Math.max(20, Math.round(rating * 0.8 + runs * 0.002 + wickets * 0.08 + matches * 0.04)),
      );
      const fanPulse = Number(Math.min(10, Math.max(3.0, rating * 0.095)).toFixed(1));
      const setCode: AuctionSetCode =
        role === 'Batter'
          ? 'BA1'
          : role === 'All-Rounder'
            ? 'AL1'
            : role === 'Wicketkeeper'
              ? 'WK1'
              : 'FA1';

      players.push({
        id: `csv_${Date.now()}_${i}`,
        slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
        name,
        country,
        isOverseas: country.toLowerCase() !== 'india',
        age: Math.min(39, Math.max(19, Math.round(20 + matches / 25))),
        role,
        battingStyle,
        bowlingStyle,
        position,
        category,
        starRating,
        basePriceLakhs,
        battingRating: role === 'Bowler' ? 40 : rating,
        bowlingRating: role === 'Batter' || role === 'Wicketkeeper' ? 22 : rating,
        overallRating: rating,
        setCode,
        setName: SET_LABELS[setCode],
        setOrder: SET_DISPLAY_ORDER.indexOf(setCode) + 1,
        fantasyPoints,
        fanPulse,
        fanPulseLabel: getPlayerFanPulseLabel(fanPulse),
        matches,
        runs,
        battingAvg,
        strikeRate,
        wickets,
        economy,
        rating,
        isSample: false,
      });
      continue;
    }

    const name = row.name || cols[0];
    const country = row.country || cols[1] || 'India';
    const age = Number(row.age || cols[2] || 25);
    const role = normalizeRoleLabel(row.role || cols[3] || 'Batter');
    const battingStyle = row.battingStyle || cols[4] || 'Right-hand Bat';
    const bowlingStyle = row.bowlingStyle || cols[5] || 'Right-arm Medium';
    const categoryRaw = (row.category || cols[6] || 'Base') as PlayerCategory;
    const category: PlayerCategory = VALID_CATEGORIES.includes(categoryRaw) ? categoryRaw : 'Base';
    const starRaw = Number(row.starRating || cols[7] || 3);
    const starRating = Math.min(5, Math.max(1, Math.round(starRaw))) as 1 | 2 | 3 | 4 | 5;
    const basePriceLakhs = Math.max(20, Math.round(Number(row.basePriceLakhs || cols[8] || 50)));
    const battingRating = Math.min(99, Math.max(10, Math.round(Number(row.battingRating || cols[9] || 70))));
    const bowlingRating = Math.min(99, Math.max(10, Math.round(Number(row.bowlingRating || cols[10] || 60))));
    const overallRating = Math.min(
      99,
      Math.max(10, Math.round(Number(row.overallRating || cols[11] || Math.round((battingRating + bowlingRating) / 2)))),
    );

    if (!name) {
      errors.push(`Row ${i + 1}: Player name is required.`);
      continue;
    }

    const setCode: AuctionSetCode =
      starRating === 5
        ? 'M1'
        : role === 'Batter'
          ? 'BA1'
          : role === 'All-Rounder'
            ? 'AL1'
            : role === 'Wicketkeeper'
              ? 'WK1'
              : 'FA1';
    const fantasyPoints = Math.min(
      100,
      Math.max(20, Math.round(overallRating * 0.82 + starRating * 3.5)),
    );
    const fanPulse = Number(
      Math.min(10, Math.max(3.0, (overallRating * 0.85 + starRating * 2) / 10)).toFixed(1),
    );

    players.push({
      id: `csv_${Date.now()}_${i}`,
      name,
      country,
      isOverseas: country.toLowerCase() !== 'india',
      age: Number.isFinite(age) ? age : 25,
      role,
      battingStyle,
      bowlingStyle,
      category,
      starRating,
      basePriceLakhs,
      battingRating,
      bowlingRating,
      overallRating,
      setCode,
      setName: SET_LABELS[setCode],
      setOrder: SET_DISPLAY_ORDER.indexOf(setCode) + 1,
      fantasyPoints,
      fanPulse,
      fanPulseLabel: getPlayerFanPulseLabel(fanPulse),
      isSample: false,
    });
  }

  return { players, errors };
}

export function exportPlayersCsv(players: Player[]): string {
  const header =
    'name,country,age,role,battingStyle,bowlingStyle,category,starRating,basePriceLakhs,battingRating,bowlingRating,overallRating,setCode,fantasyPoints,fanPulse';
  const rows = players.map((p) =>
    [
      p.name.replace(/,/g, ' '),
      p.country.replace(/,/g, ' '),
      p.age,
      p.role,
      p.battingStyle.replace(/,/g, ' '),
      p.bowlingStyle.replace(/,/g, ' '),
      p.category,
      p.starRating,
      p.basePriceLakhs,
      p.battingRating,
      p.bowlingRating,
      p.overallRating,
      p.setCode ?? 'BA1',
      getPlayerFantasyPoints(p),
      getPlayerFanPulse(p),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}
