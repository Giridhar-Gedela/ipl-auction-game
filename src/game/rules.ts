import type {
  AuctionFormat,
  AuctionSetCode,
  AuctionSettings,
  AuctionState,
  FinalAuctionReport,
  IplPointsTableRow,
  Player,
  PlayerCategory,
  PlayerRole,
  PurchaseRecord,
  RoomTeam,
  TeamLineup,
  TeamStrengthReport,
  TeamWeaknessBucket,
  TeamWeaknessReport,
  TradeProposal,
} from '../../shared/types';
import { lookupFormerTeamCode } from '../data/formerTeams';

export const DEFAULT_AUCTION_SETTINGS: AuctionSettings = {
  startingPurseLakhs: 12000, // ₹120 Crore
  timerSeconds: 15,
  defaultIncrementLakhs: 10,
  enable25CrCap: false,
  enable15CrCap: false,
  enableTwoStarCap: false,
  maxPlayers25CrPlus: 1,
  maxPlayers15CrPlus: 3,
  maxTwoStarPlayers: 25,
  maxSquadSize: 25,
  botThinkingDelayMs: 1000,
  commentaryCharacter: 'all',
  commentaryLanguage: 'telugu',
  commentaryIntensity: 'censored',
  soundEffectsEnabled: true,
  hostCommentaryVolume: 0.85,
  showPlayerStatsDuringBidding: true,
  auctionFormat: 'mega',
  playMode: 'auction',
  maxOverseasPlayers: 8,
  maxIndianPlayers: 17,
  rtmCardsPerTeam: 4,
  tradeWindowMinutes: 5,
};

export function getPlayerFormerTeamCode(player: Pick<Player, 'name' | 'previousTeamCode'>): string | undefined {
  return lookupFormerTeamCode(player.name, player.previousTeamCode);
}

export function getAcceptedTradePartners(teamId: string, trades: TradeProposal[] = []): Set<string> {
  const partners = new Set<string>();
  for (const t of trades) {
    if (t.status !== 'accepted') continue;
    if (t.fromTeamId === teamId) partners.add(t.toTeamId);
    else if (t.toTeamId === teamId) partners.add(t.fromTeamId);
  }
  return partners;
}

export interface AuctionFormatPreset {
  id: AuctionFormat;
  label: string;
  subtitle: string;
  startingPurseLakhs: number;
  maxSquadSize: number;
  maxOverseas: number;
  maxIndian: number;
  rtmCards: number;
  impactSubsCount: number;
  allowDraft: boolean;
  poolLimit?: number;
}

export const PRIMARY_AUCTION_FORMATS: AuctionFormat[] = ['mega', 'playing_xi', 'squad_16'];

export const AUCTION_FORMAT_PRESETS: Record<AuctionFormat, AuctionFormatPreset> = {
  mega: {
    id: 'mega',
    label: 'Mega Auction',
    subtitle: '25 players · 8 OS / 17 IND · 4 RTMs',
    startingPurseLakhs: 12000,
    maxSquadSize: 25,
    maxOverseas: 8,
    maxIndian: 17,
    rtmCards: 4,
    impactSubsCount: 4,
    allowDraft: false,
  },
  playing_xi: {
    id: 'playing_xi',
    label: 'Playing XI',
    subtitle: '12 players · 4 OS / 8 IND · 2 RTMs',
    startingPurseLakhs: 9000,
    maxSquadSize: 12,
    maxOverseas: 4,
    maxIndian: 8,
    rtmCards: 2,
    impactSubsCount: 1,
    allowDraft: true,
  },
  squad_16: {
    id: 'squad_16',
    label: '16-Player Squad',
    subtitle: '16 players · 5 OS / 11 IND · 2 RTMs',
    startingPurseLakhs: 10000,
    maxSquadSize: 16,
    maxOverseas: 5,
    maxIndian: 11,
    rtmCards: 2,
    impactSubsCount: 4,
    allowDraft: true,
  },
  impact_squad: {
    id: 'impact_squad',
    label: '16-Player Squad',
    subtitle: '16 players · 5 OS / 11 IND · 2 RTMs',
    startingPurseLakhs: 10000,
    maxSquadSize: 16,
    maxOverseas: 5,
    maxIndian: 11,
    rtmCards: 2,
    impactSubsCount: 4,
    allowDraft: true,
  },
  quick: {
    id: 'quick',
    label: 'Quick Auction',
    subtitle: '₹60 Cr · Fast 60-player pool',
    startingPurseLakhs: 6000,
    maxSquadSize: 12,
    maxOverseas: 4,
    maxIndian: 8,
    rtmCards: 2,
    impactSubsCount: 1,
    allowDraft: true,
    poolLimit: 60,
  },
};

export function getFormatLimits(settings: Partial<AuctionSettings> | undefined) {
  const format = settings?.auctionFormat ?? 'mega';
  const preset = AUCTION_FORMAT_PRESETS[format] ?? AUCTION_FORMAT_PRESETS.mega;
  const playMode: 'auction' | 'draft' =
    preset.allowDraft && settings?.playMode === 'draft' ? 'draft' : 'auction';
  return {
    format: preset.id,
    playMode,
    maxSquadSize: settings?.maxSquadSize ?? preset.maxSquadSize,
    maxOverseas: settings?.maxOverseasPlayers ?? preset.maxOverseas,
    maxIndian: settings?.maxIndianPlayers ?? preset.maxIndian,
    rtmCards: playMode === 'draft' ? 0 : (settings?.rtmCardsPerTeam ?? preset.rtmCards),
    allowDraft: preset.allowDraft,
  };
}

export const LINEUP_XI_SLOTS: { index: number; label: string; tag: string }[] = [
  { index: 0, label: 'Opener 1', tag: 'BAT' },
  { index: 1, label: 'Opener 2', tag: 'BAT' },
  { index: 2, label: 'No. 3', tag: 'TOP' },
  { index: 3, label: 'No. 4', tag: 'MID' },
  { index: 4, label: 'No. 5', tag: 'MID' },
  { index: 5, label: 'No. 6', tag: 'FIN' },
  { index: 6, label: 'No. 7', tag: 'AR' },
  { index: 7, label: 'No. 8', tag: 'AR / BOWL' },
  { index: 8, label: 'No. 9', tag: 'BOWL' },
  { index: 9, label: 'No. 10', tag: 'BOWL' },
  { index: 10, label: 'No. 11', tag: 'DEATH' },
];

export const LINEUP_IMPACT_SLOTS: { index: number; label: string; tag: string }[] = [
  { index: 0, label: 'Impact Sub 1', tag: 'IMP' },
  { index: 1, label: 'Impact Sub 2', tag: 'IMP' },
  { index: 2, label: 'Impact Sub 3', tag: 'IMP' },
  { index: 3, label: 'Impact Sub 4', tag: 'IMP' },
];

export function createEmptyLineup(): TeamLineup {
  return {
    playingXi: Array<string | null>(11).fill(null),
    impactSubs: Array<string | null>(4).fill(null),
  };
}

export function sanitizeTeamLineup(
  raw: Partial<TeamLineup> | undefined,
  ownedPlayerIds: Set<string>,
): TeamLineup {
  const seen = new Set<string>();
  const cleanSlot = (id: string | null | undefined): string | null => {
    if (!id || typeof id !== 'string') return null;
    if (!ownedPlayerIds.has(id) || seen.has(id)) return null;
    seen.add(id);
    return id;
  };
  const playingXi = Array.from({ length: 11 }, (_, i) => cleanSlot(raw?.playingXi?.[i]));
  const impactSubs = Array.from({ length: 4 }, (_, i) => cleanSlot(raw?.impactSubs?.[i]));
  return { playingXi, impactSubs };
}

export function autoSuggestTeamLineup(purchases: PurchaseRecord[]): TeamLineup {
  const players = purchases.map((p) => p.player);
  const used = new Set<string>();
  const xi = Array<string | null>(11).fill(null);
  const subs = Array<string | null>(4).fill(null);

  const pickNext = (predicate: (p: Player) => boolean, sortScore: (p: Player) => number): string | null => {
    const candidates = players
      .filter((p) => !used.has(p.id) && predicate(p))
      .sort((a, b) => sortScore(b) - sortScore(a));
    if (candidates.length === 0) return null;
    used.add(candidates[0].id);
    return candidates[0].id;
  };

  const posLower = (p: Player) => (p.position ?? '').toLowerCase();

  // 1-2: Openers
  xi[0] = pickNext(
    (p) => p.role !== 'Bowler' && (posLower(p).includes('open') || posLower(p).includes('top')),
    (p) => p.battingRating,
  );
  xi[1] = pickNext(
    (p) => p.role !== 'Bowler' && (posLower(p).includes('open') || posLower(p).includes('top')),
    (p) => p.battingRating,
  );
  // 3-5: Top / Middle / Keeper
  xi[2] = pickNext((p) => p.role === 'Batter' || p.role === 'Wicketkeeper', (p) => p.battingRating);
  xi[3] = pickNext((p) => p.role === 'Wicketkeeper' || p.role === 'Batter', (p) => p.battingRating);
  xi[4] = pickNext((p) => p.role !== 'Bowler', (p) => p.battingRating);
  // 6: Finisher
  xi[5] = pickNext(
    (p) => p.role !== 'Bowler' && (posLower(p).includes('finish') || posLower(p).includes('lower') || p.role === 'All-Rounder'),
    (p) => p.battingRating,
  );
  // 7-8: All-rounders / Bowling AR
  xi[6] = pickNext((p) => p.role === 'All-Rounder', (p) => p.overallRating);
  xi[7] = pickNext((p) => p.role === 'All-Rounder' || p.role === 'Bowler', (p) => p.bowlingRating);
  // 9-11: Bowlers
  for (let s = 8; s <= 10; s++) {
    xi[s] = pickNext((p) => p.role === 'Bowler' || p.role === 'All-Rounder', (p) => p.bowlingRating);
  }
  // Fill any empty XI slots with highest overall remaining
  for (let s = 0; s < 11; s++) {
    if (!xi[s]) {
      xi[s] = pickNext(() => true, (p) => p.overallRating);
    }
  }
  // Impact Subs (up to 4)
  for (let s = 0; s < 4; s++) {
    subs[s] = pickNext(() => true, (p) => p.overallRating);
  }

  return { playingXi: xi, impactSubs: subs };
}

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
  M1: 'Marquee Set 1',
  BA1: 'Set 2 · Specialist Batters',
  AL1: 'Set 3 · All-Rounders',
  WK1: 'WK1',
  FA1: 'FA1',
  SP1: 'SP1',
  UBA: 'UBA1',
  UAL: 'Set 4 · Emerging All-Rounders',
  UWK: 'Set 4 · Emerging Wicketkeepers',
  UFA: 'Set 4 · Emerging Fast Bowlers',
  USP: 'Set 4 · Emerging Spinners',
};

export type DisplayAuctionSetCode =
  | 'MARQUEE_1'
  | 'MARQUEE_2'
  | 'SET_1'
  | 'SET_2'
  | 'SET_3'
  | 'SET_4'
  | 'WK1'
  | 'FA1'
  | 'SP1'
  | 'UBA1';

export const DISPLAY_SET_ORDER: DisplayAuctionSetCode[] = [
  'MARQUEE_1',
  'MARQUEE_2',
  'SET_1',
  'SET_2',
  'SET_3',
  'SET_4',
  'WK1',
  'FA1',
  'SP1',
  'UBA1',
];

export const DISPLAY_SET_LABELS: Record<DisplayAuctionSetCode, string> = {
  MARQUEE_1: 'Marquee Set 1',
  MARQUEE_2: 'Marquee Set 2',
  SET_1: 'Set 1',
  SET_2: 'Set 2',
  SET_3: 'Set 3',
  SET_4: 'Set 4',
  WK1: 'WK1',
  FA1: 'FA1',
  SP1: 'SP1',
  UBA1: 'UBA1',
};

const KNOWN_FA1_NAMES = new Set([
  'akash deep',
  'anrich nortje',
  'avesh khan',
  'deepak chahar',
  'jaydev unadkat',
  'matheesha pathirana',
  'trent boult',
  'tushar deshpande',
]);

const KNOWN_SP1_NAMES = new Set([
  'allah ghazanfar',
  'allah mohammad ghazanfar',
  'arab gul',
  'maheesh theekshana',
  'mujeeb ur rahman',
]);

const KNOWN_WK1_NAMES = new Set([
  'connor esterhuizen',
  'kusal mendis',
  'rahul tripathi',
  'shai hope',
]);

const KNOWN_UBA1_NAMES = new Set([
  'himmat singh',
  'mahipal lomror',
  'nitish rana',
  'pukhraj mann',
  'sahil parakh',
  'shahrukh khan',
]);

/**
 * Classifies every player into the authentic IPL Auction Set format:
 * Marquee Set 1, Marquee Set 2, Set 1 (1.00–1.50 Cr), Set 2 (75 L),
 * Set 3 (50 L), Set 4 (30–40 L), WK1, FA1, SP1, UBA1.
 */
export function getDisplaySetCode(player: Player): DisplayAuctionSetCode {
  const lowerName = player.name.trim().toLowerCase();

  if (KNOWN_WK1_NAMES.has(lowerName)) return 'WK1';
  if (KNOWN_FA1_NAMES.has(lowerName)) return 'FA1';
  if (KNOWN_SP1_NAMES.has(lowerName)) return 'SP1';
  if (KNOWN_UBA1_NAMES.has(lowerName)) return 'UBA1';

  const base = player.basePriceLakhs ?? 30;
  const ovr = player.overallRating ?? 75;
  const isUncappedCode = Boolean(
    player.setCode && ['UBA', 'UAL', 'UWK', 'UFA', 'USP'].includes(player.setCode),
  );

  // Marquee Set 1: flagship 2.00 Cr superstars (~52 players)
  if (player.setCode === 'M1' || (base >= 200 && ovr >= 91)) {
    return 'MARQUEE_1';
  }

  // Marquee Set 2: remaining 2.00 Cr marquee tier
  if (base >= 200) {
    return 'MARQUEE_2';
  }

  // Specialist role sets for capped keepers/pacers/spinners in 1.00–1.50 Cr or unplaced roles
  if (!isUncappedCode && player.role === 'Wicketkeeper' && base >= 75 && ovr <= 85) {
    return 'WK1';
  }
  if (
    !isUncappedCode &&
    player.role === 'Bowler' &&
    player.bowlingDiscipline === 'Spin' &&
    base >= 75 &&
    ovr <= 85
  ) {
    return 'SP1';
  }
  if (
    !isUncappedCode &&
    player.role === 'Bowler' &&
    player.bowlingDiscipline === 'Pace' &&
    base >= 100 &&
    ovr <= 84
  ) {
    return 'FA1';
  }

  // Base-price tiers matching screenshot format
  if (base >= 100) return 'SET_1';
  if (base >= 75) return 'SET_2';
  if (base >= 50) return 'SET_3';

  // Uncapped batters bucket vs Set 4 general tier
  if (player.role === 'Batter' && (isUncappedCode || base <= 40)) {
    return 'UBA1';
  }
  return 'SET_4';
}

export function formatShortBasePrice(lakhs: number): string {
  const safe = Math.max(0, Math.round(lakhs));
  if (safe >= 100) {
    return `${(safe / 100).toFixed(2)} Cr`;
  }
  return `${safe} L`;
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

export function isPlayerOverseas(player: Pick<Player, 'country' | 'isOverseas'>): boolean {
  if (player.isOverseas === 1) return true;
  if (player.isOverseas === 0) return false;
  return player.country.trim().toLowerCase() !== 'india';
}

export function getMinBidIncrementLakhs(currentBidLakhs: number, _basePriceLakhs?: number): number {
  if (currentBidLakhs < 100) return 5; // Under ₹1 Cr -> +₹5L
  if (currentBidLakhs < 200) return 10; // ₹1 Cr to under ₹2 Cr -> +₹10L
  if (currentBidLakhs < 500) return 20; // ₹2 Cr to under ₹5 Cr -> +₹20L
  if (currentBidLakhs < 1000) return 25; // ₹5 Cr to under ₹10 Cr -> +₹25L
  return 50; // ₹10 Cr+ -> +₹50L
}

export function getNextSteppedBidLakhs(
  currentBidLakhs: number,
  basePriceLakhs: number,
  hasCurrentBid: boolean,
): number {
  if (!hasCurrentBid) return basePriceLakhs;
  return currentBidLakhs + getMinBidIncrementLakhs(currentBidLakhs, basePriceLakhs);
}

export function getPlayerPhaseSummary(player: Player): string {
  const pos = (player.position ?? '').trim().toLowerCase();
  const bowl = (player.bowlingDiscipline ?? '').trim().toLowerCase();
  const bowlStyle = (player.bowlingStyle ?? '').toLowerCase();

  if (player.role === 'Bowler') {
    const discipline =
      bowl === 'spin' || bowlStyle.includes('spin') || bowlStyle.includes('break') || bowlStyle.includes('orthodox')
        ? 'Spinner'
        : 'Pacer';
    const phases =
      discipline === 'Spinner'
        ? 'Mid overs'
        : pos.includes('death')
          ? 'New ball & death'
          : 'New ball & death';
    return `${phases} · ${discipline}`;
  }

  if (player.role === 'All-Rounder') {
    const batLabel = pos.includes('open')
      ? 'Opener / Middle order'
      : pos.includes('lower') || pos.includes('finish')
        ? 'Finisher / Middle order'
        : 'Middle order / Finisher';
    const bowlLabel =
      bowl === 'spin' || bowlStyle.includes('spin') || bowlStyle.includes('break')
        ? 'mid overs'
        : 'new ball & death';
    return `${batLabel} · ${bowlLabel}`;
  }

  if (pos.includes('open') || pos.includes('top')) return 'Opener / Top order';
  if (pos.includes('lower') || pos.includes('finish')) return 'Finisher / Middle order';
  return 'Middle order / Top order';
}

export function computeTeamWeakness(
  teamId: string,
  purchases: PurchaseRecord[],
): TeamWeaknessReport {
  const teamPurchases = purchases.filter((p) => p.teamId === teamId);
  let openers = 0;
  let middleOrder = 0;
  let keeper = 0;
  let finisher = 0;
  let newBall = 0;
  let midOvers = 0;
  let death = 0;
  let overseasCount = 0;

  for (const pur of teamPurchases) {
    const pl = pur.player;
    if (isPlayerOverseas(pl)) overseasCount += 1;
    const pos = (pl.position ?? '').toLowerCase();
    const bowl = (pl.bowlingDiscipline ?? '').toLowerCase();
    const bowlStyle = (pl.bowlingStyle ?? '').toLowerCase();
    const isSpinner =
      bowl === 'spin' ||
      bowlStyle.includes('spin') ||
      bowlStyle.includes('break') ||
      bowlStyle.includes('orthodox') ||
      bowlStyle.includes('chinaman');
    const isBowlerCapable =
      pl.role === 'Bowler' ||
      (pl.role === 'All-Rounder' && pl.bowlingRating >= 55);

    if (pl.role === 'Wicketkeeper') {
      keeper += 1;
    }
    if (pos.includes('open') || pos.includes('top')) {
      openers += 1;
    } else if (pos.includes('middle') && pl.role !== 'Bowler') {
      middleOrder += 1;
    }
    if (
      (pos.includes('lower') || pos.includes('finish') || (pl.role === 'All-Rounder' && pl.battingRating >= 68)) &&
      pl.role !== 'Bowler'
    ) {
      finisher += 1;
    }
    if (pl.role === 'Batter' && !pos.includes('open') && !pos.includes('top') && !pos.includes('lower')) {
      // ensure pure batters count in middle order if unspecified
      if (!pos.includes('middle')) middleOrder += 1;
    }

    if (isBowlerCapable) {
      if (isSpinner) {
        midOvers += 1;
      } else {
        newBall += 1;
        death += 1;
      }
    }
  }

  const makeBucket = (
    key: TeamWeaknessBucket['key'],
    label: string,
    have: number,
    target: number,
  ): TeamWeaknessBucket => ({
    key,
    label,
    have,
    target,
    status: have >= target ? 'filled' : have > 0 ? 'partial' : 'empty',
  });

  const buckets: TeamWeaknessBucket[] = [
    makeBucket('openers', 'Openers', openers, 2),
    makeBucket('middle_order', 'Middle order', middleOrder, 2),
    makeBucket('keeper', 'Keeper', keeper, 1),
    makeBucket('finisher', 'Finisher', finisher, 1),
    makeBucket('new_ball', 'New ball', newBall, 2),
    makeBucket('mid_overs', 'Mid overs', midOvers, 2),
    makeBucket('death', 'Death', death, 2),
  ];

  const needs = buckets
    .filter((b) => b.have < b.target)
    .map((b) => b.label.toLowerCase());

  return { teamId, buckets, needs, overseasCount };
}

export function getPlayerFantasyPoints(player: Player): number {
  if (typeof player.fantasyPoints === 'number' && Number.isFinite(player.fantasyPoints)) {
    return Math.round(player.fantasyPoints);
  }
  return Math.round(player.overallRating * 16);
}

/** Normalize raw fantasy points (roughly 200–2650 in dataset) to a crisp 0–100 display score. */
export function getPlayerFantasyScore100(playerOrRaw: Player | number): number {
  const raw =
    typeof playerOrRaw === 'number' ? playerOrRaw : getPlayerFantasyPoints(playerOrRaw);
  const clamped = Math.max(0, Math.min(2650, raw));
  return Math.max(1, Math.min(100, Math.round((clamped / 2650) * 100)));
}

export function formatFantasyScore100(playerOrRaw: Player | number): string {
  return `${getPlayerFantasyScore100(playerOrRaw)}/100`;
}

export function getPlayerFanPulse(player: Player): number {
  if (typeof player.fanPulse === 'number' && Number.isFinite(player.fanPulse)) {
    return Math.min(100, Math.max(0, Math.round(player.fanPulse)));
  }
  return Math.min(100, Math.max(30, Math.round(player.overallRating * 0.92)));
}

export function formatFanPulseOutOf10(fanPulseRaw: number): string {
  const clamped = Math.min(10, Math.max(0, fanPulseRaw / 10));
  return clamped % 1 === 0 ? `${clamped.toFixed(1)}` : clamped.toFixed(1);
}

export function getPlayerFanPulseLabel(fanPulse: number, fallback?: string): string {
  if (fallback) return fallback;
  if (fanPulse >= 93) return 'Fan Favorite';
  if (fanPulse >= 86) return 'Clutch Icon';
  if (fanPulse >= 78) return 'Crowd Puller';
  if (fanPulse >= 68) return 'Cult Hero';
  if (fanPulse >= 56) return 'Rising Spark';
  return 'Dark Horse';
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

/**
 * Real-world IPL Mega Auction sequencing:
 * Combines top elite players from ALL roles (Batters, Bowlers, All-Rounders, Keepers)
 * into the opening Marquee pool, then interleaves/mixes remaining capped and uncapped
 * players across roles into balanced mixed sets — never separating strictly into all-batters
 * then all-bowlers — while guaranteeing a non-repeating shuffle every game.
 */
export function buildNonRepeatingAuctionSequence(
  players: Player[],
  previousHashes: string[] = [],
  rng?: () => number,
): { players: Player[]; sequenceHash: string } {
  const rand = rng ?? cryptoFallbackRng;
  const blocked = new Set(previousHashes.filter(Boolean));

  const buckets = new Map<DisplayAuctionSetCode, Player[]>();
  for (const code of DISPLAY_SET_ORDER) {
    buckets.set(code, []);
  }

  for (const p of players) {
    const code = getDisplaySetCode(p);
    buckets.get(code)!.push(p);
  }

  // Partition a pool into role buckets, shuffle each, and interleave cleanly for mixed IPL sets
  const interleaveRolesMixed = (pool: Player[]): Player[] => {
    const byRole: Record<PlayerRole, Player[]> = {
      Batter: [],
      Bowler: [],
      'All-Rounder': [],
      Wicketkeeper: [],
    };
    for (const p of pool) {
      (byRole[p.role] ?? byRole.Batter).push(p);
    }
    for (const role of Object.keys(byRole) as PlayerRole[]) {
      fisherYatesInPlace(byRole[role], rand);
    }
    const mixed: Player[] = [];
    const roleOrder: PlayerRole[] = ['Batter', 'Bowler', 'All-Rounder', 'Wicketkeeper'];
    while (
      byRole.Batter.length > 0 ||
      byRole.Bowler.length > 0 ||
      byRole['All-Rounder'].length > 0 ||
      byRole.Wicketkeeper.length > 0
    ) {
      const wave: Player[] = [];
      for (let cycle = 0; cycle < 3; cycle++) {
        for (const r of roleOrder) {
          const next = byRole[r].pop();
          if (next) wave.push(next);
        }
      }
      fisherYatesInPlace(wave, rand);
      mixed.push(...wave);
    }
    return mixed;
  };

  let ordered: Player[] = [];
  let hash = '';

  for (let attempt = 0; attempt < 12; attempt++) {
    const candidate: Player[] = [];
    for (const code of DISPLAY_SET_ORDER) {
      const pool = buckets.get(code) ?? [];
      if (pool.length === 0) continue;
      if (code === 'MARQUEE_1' || code === 'MARQUEE_2' || code.startsWith('SET_')) {
        candidate.push(...interleaveRolesMixed([...pool]));
      } else {
        candidate.push(...fisherYatesInPlace([...pool], rand));
      }
    }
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
  squadCount: number;
  overseasCount: number;
  indianCount: number;
} {
  let players25CrPlus = 0;
  let players15CrPlus = 0;
  let squadCount = 0;
  let overseasCount = 0;
  let indianCount = 0;

  for (const p of purchases) {
    if (p.teamId !== teamId) continue;
    squadCount += 1;
    if (isPlayerOverseas(p.player)) overseasCount += 1;
    else indianCount += 1;
    if (p.priceLakhs >= 2500) players25CrPlus += 1;
    if (p.priceLakhs >= 1500) players15CrPlus += 1;
  }

  return { players25CrPlus, players15CrPlus, twoStarPlayers: 0, squadCount, overseasCount, indianCount };
}

export interface BidValidationResult {
  valid: boolean;
  reason?: string;
}

export function validateDraftPick(params: {
  team: RoomTeam | undefined;
  player: Player | undefined;
  settings: AuctionSettings;
  purchases: PurchaseRecord[];
}): BidValidationResult {
  const { team, player, settings, purchases } = params;
  if (!team) return { valid: false, reason: 'Team not found.' };
  if (!player) return { valid: false, reason: 'Player not found.' };
  if (purchases.some((p) => p.playerId === player.id)) {
    return { valid: false, reason: `${player.name} has already been drafted.` };
  }
  const counts = getTeamRestrictionCounts(team.id, purchases);
  const limits = getFormatLimits(settings);
  if (counts.squadCount >= limits.maxSquadSize) {
    return { valid: false, reason: `Squad full! Max ${limits.maxSquadSize} players allowed.` };
  }
  const isOS = isPlayerOverseas(player);
  if (isOS && counts.overseasCount >= limits.maxOverseas) {
    return {
      valid: false,
      reason: `Overseas limit reached (${counts.overseasCount}/${limits.maxOverseas}). Pick an Indian player.`,
    };
  }
  if (!isOS && counts.indianCount >= limits.maxIndian) {
    return {
      valid: false,
      reason: `Indian player limit reached (${counts.indianCount}/${limits.maxIndian}). Pick an overseas player.`,
    };
  }
  return { valid: true };
}

export function validateTradeSwap(params: {
  fromTeamId: string;
  toTeamId: string;
  offerPlayer?: Player;
  requestPlayer?: Player;
  offerPlayers?: Player[];
  requestPlayers?: Player[];
  offerCashLakhs?: number;
  requestCashLakhs?: number;
  fromTeamPurseLakhs?: number;
  toTeamPurseLakhs?: number;
  existingTrades?: TradeProposal[];
  settings: AuctionSettings;
  purchases: PurchaseRecord[];
}): BidValidationResult {
  const {
    fromTeamId,
    toTeamId,
    offerPlayer,
    requestPlayer,
    offerPlayers: offerListRaw,
    requestPlayers: requestListRaw,
    offerCashLakhs = 0,
    requestCashLakhs = 0,
    fromTeamPurseLakhs,
    toTeamPurseLakhs,
    existingTrades = [],
    settings,
    purchases,
  } = params;

  if (fromTeamId === toTeamId) {
    return { valid: false, reason: 'Cannot trade with your own franchise.' };
  }

  const offerPlayers = offerListRaw ?? (offerPlayer ? [offerPlayer] : []);
  const requestPlayers = requestListRaw ?? (requestPlayer ? [requestPlayer] : []);

  if (offerPlayers.length < 1 || offerPlayers.length > 2) {
    return { valid: false, reason: 'You must offer 1 or 2 players in a trade.' };
  }
  if (requestPlayers.length < 1 || requestPlayers.length > 2) {
    return { valid: false, reason: 'You must request 1 or 2 players in a trade.' };
  }
  if (offerPlayers.length === 2 && requestPlayers.length === 2) {
    return { valid: false, reason: 'Only 1-for-1, 1-for-2, or 2-for-1 player trades are allowed.' };
  }

  const offerIds = new Set(offerPlayers.map((p) => p.id));
  const reqIds = new Set(requestPlayers.map((p) => p.id));
  if (offerIds.size !== offerPlayers.length || reqIds.size !== requestPlayers.length) {
    return { valid: false, reason: 'Duplicate players cannot be included in a trade.' };
  }

  // Max 2 different trade partner teams per franchise
  const fromPartners = getAcceptedTradePartners(fromTeamId, existingTrades);
  if (fromPartners.size >= 2 && !fromPartners.has(toTeamId)) {
    return { valid: false, reason: 'Trade limit reached: each team can trade with at most 2 different teams.' };
  }
  const toPartners = getAcceptedTradePartners(toTeamId, existingTrades);
  if (toPartners.size >= 2 && !toPartners.has(fromTeamId)) {
    return { valid: false, reason: 'Target franchise has already traded with 2 different teams.' };
  }

  const limits = getFormatLimits(settings);
  const cleanOfferCash = Math.max(0, Math.round(offerCashLakhs || 0));
  const cleanReqCash = Math.max(0, Math.round(requestCashLakhs || 0));

  if (limits.playMode === 'draft' && (cleanOfferCash > 0 || cleanReqCash > 0)) {
    return { valid: false, reason: 'Cash trades are not available in Squad Draft mode.' };
  }

  if (fromTeamPurseLakhs !== undefined && cleanOfferCash > fromTeamPurseLakhs) {
    return {
      valid: false,
      reason: `Insufficient leftover purse! You only have ${formatLakhs(fromTeamPurseLakhs)} remaining.`,
    };
  }
  if (toTeamPurseLakhs !== undefined && cleanReqCash > toTeamPurseLakhs) {
    return {
      valid: false,
      reason: `Target team only has ${formatLakhs(toTeamPurseLakhs)} remaining in their purse.`,
    };
  }

  const fromCounts = getTeamRestrictionCounts(fromTeamId, purchases);
  const toCounts = getTeamRestrictionCounts(toTeamId, purchases);

  const offerOS = offerPlayers.filter((p) => isPlayerOverseas(p)).length;
  const offerIND = offerPlayers.length - offerOS;
  const reqOS = requestPlayers.filter((p) => isPlayerOverseas(p)).length;
  const reqIND = requestPlayers.length - reqOS;

  const nextFromSquad = fromCounts.squadCount - offerPlayers.length + requestPlayers.length;
  const nextToSquad = toCounts.squadCount - requestPlayers.length + offerPlayers.length;
  if (nextFromSquad > limits.maxSquadSize || nextToSquad > limits.maxSquadSize) {
    return {
      valid: false,
      reason: `Trade exceeds max squad size (${limits.maxSquadSize} players).`,
    };
  }

  const nextFromOS = fromCounts.overseasCount - offerOS + reqOS;
  const nextFromIND = fromCounts.indianCount - offerIND + reqIND;
  const nextToOS = toCounts.overseasCount - reqOS + offerOS;
  const nextToIND = toCounts.indianCount - reqIND + offerIND;

  if (nextFromOS > limits.maxOverseas || nextToOS > limits.maxOverseas) {
    return {
      valid: false,
      reason: `Trade exceeds the overseas cap (${limits.maxOverseas} max per team).`,
    };
  }
  if (nextFromIND > limits.maxIndian || nextToIND > limits.maxIndian) {
    return {
      valid: false,
      reason: `Trade exceeds the Indian player cap (${limits.maxIndian} max per team).`,
    };
  }

  return { valid: true };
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

  if (auctionState.status !== 'live') {
    return { valid: false, reason: 'Auction is not currently live.' };
  }
  if (
    !player ||
    auctionState.phase === 'sold' ||
    auctionState.phase === 'unsold' ||
    auctionState.phase === 'rtm'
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

  const minRequired =
    auctionState.highestBidderTeamId === null
      ? player.basePriceLakhs
      : auctionState.currentBidLakhs +
        getMinBidIncrementLakhs(auctionState.currentBidLakhs, player.basePriceLakhs);

  if (bidAmountLakhs < minRequired) {
    return {
      valid: false,
      reason: `Minimum valid bid is ${formatLakhs(minRequired)}.`,
    };
  }

  if (bidAmountLakhs > team.purseLakhs) {
    return {
      valid: false,
      reason: `Insufficient purse! ${team.name} only has ${formatLakhs(team.purseLakhs)} remaining.`,
    };
  }

  const counts = getTeamRestrictionCounts(team.id, purchases);
  const limits = getFormatLimits(settings);

  if (counts.squadCount >= limits.maxSquadSize) {
    return {
      valid: false,
      reason: `Squad full! Maximum ${limits.maxSquadSize} players allowed per team.`,
    };
  }

  const isOS = isPlayerOverseas(player);
  if (isOS && counts.overseasCount >= limits.maxOverseas) {
    return {
      valid: false,
      reason: `Overseas limit reached! Max ${limits.maxOverseas} overseas players allowed.`,
    };
  }
  if (!isOS && counts.indianCount >= limits.maxIndian) {
    return {
      valid: false,
      reason: `Indian player limit reached! Max ${limits.maxIndian} Indian players allowed.`,
    };
  }

  if (
    settings.enable25CrCap !== false &&
    bidAmountLakhs >= 2500 &&
    counts.players25CrPlus >= settings.maxPlayers25CrPlus
  ) {
    return {
      valid: false,
      reason: `Restriction: Max ${settings.maxPlayers25CrPlus} player(s) allowed at ₹25 Cr+ (${team.code} already reached limit).`,
    };
  }

  if (
    settings.enable15CrCap !== false &&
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
    const tier = p.player.overallRating >= 90 ? 5 : p.player.overallRating >= 84 ? 4 : p.player.overallRating >= 76 ? 3 : 2;
    starCounts[tier] = (starCounts[tier] || 0) + 1;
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

  // Squad Balance Coverage (Batters >= 3, Bowlers >= 3, AR >= 2, WK >= 1, Size >= 11)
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
  const avgFanPulse = Math.round(totalFanPulse / count);

  // Purse efficiency: reward high fantasy points gained per lakh spent + healthy purse reserve
  const fantasyPer100Lakhs = totalFantasyPoints / Math.max(1, totalSpentLakhs / 100);
  const cushionBonus = Math.min(18, Math.round((team.purseLakhs / Math.max(1, team.startingPurseLakhs)) * 22));
  const purseEfficiencyScore = Math.max(
    15,
    Math.min(100, Math.round(fantasyPer100Lakhs * 0.42 + cushionBonus)),
  );
  const budgetEfficiency = purseEfficiencyScore;

  // Composite Winner Score (0-100): Total Fantasy Points (50%) + Squad Balance (30%) + Purse Efficiency (20%)
  const fantasyComponent = Math.min(
    100,
    Math.round((totalFantasyPoints / 16000) * 72 + (avgFantasyPoints / 1700) * 28),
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

  // Deterministic 14-match league simulation across all 10 franchises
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

  // Pairwise round-robin probabilities scaled cleanly to 14 matches per team (70 total league wins)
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
  const targetTotalWins = Math.round((n * 14) / 2); // 70 total wins across 10 teams
  const scale = totalRaw > 0 ? targetTotalWins / totalRaw : 1;

  const integerWins = rawWins.map((w, idx) =>
    reports[idx].squadCount === 0 ? 0 : Math.min(13, Math.max(1, Math.round(w * scale))),
  );

  // Balance exact total wins to targetTotalWins if any active teams exist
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
  // Simulate IPL playoffs among the top 4 active teams to crown Season Winner & Runner-Up
  const activeTableRows = pointsTable.filter((r) => r.played > 0);
  let seasonWinner: IplPointsTableRow | null = null;
  let seasonRunnerUp: IplPointsTableRow | null = null;
  if (activeTableRows.length >= 2) {
    const teamRating = (row: IplPointsTableRow) => {
      const rep = reports.find((r) => r.teamId === row.teamId);
      if (!rep) return 0;
      return (
        row.points * 3.2 +
        row.netRunRate * 10 +
        rep.compositeScore * 0.8 +
        rep.battingStrength * 0.25 +
        rep.bowlingStrength * 0.25
      );
    };
    const playMatch = (a: IplPointsTableRow, b: IplPointsTableRow): [IplPointsTableRow, IplPointsTableRow] =>
      teamRating(a) >= teamRating(b) ? [a, b] : [b, a];

    if (activeTableRows.length >= 4) {
      const [q1Winner, q1Loser] = playMatch(activeTableRows[0], activeTableRows[1]);
      const [elimWinner] = playMatch(activeTableRows[2], activeTableRows[3]);
      const [q2Winner] = playMatch(q1Loser, elimWinner);
      [seasonWinner, seasonRunnerUp] = playMatch(q1Winner, q2Winner);
    } else {
      [seasonWinner, seasonRunnerUp] = playMatch(activeTableRows[0], activeTableRows[1]);
    }
  } else if (activeTableRows.length === 1) {
    seasonWinner = activeTableRows[0];
  }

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

    const fairValueLakhs = Math.max(
      p.player.basePriceLakhs,
      Math.round(fp * 0.48 + Math.max(0, p.player.overallRating - 72) * 18),
    );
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
      (sum, p) => sum + p.player.basePriceLakhs * (1 + Math.max(1, (p.player.overallRating - 65) / 10)),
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
  const humanReports = reports.filter((r) => r.ownerType === 'human');

  // Keep franchise strategy awards neutral without exposing which tables are AI-managed
  const botAwards: FinalAuctionReport['botAwards'] = [];
  if (activeTeams.length > 0) {
    const topTable = activeTeams[0];
    if (topTable) {
      botAwards.push({
        title: 'Apex Auction Strategist',
        teamName: topTable.teamName,
        personality: 'balanced',
        reason: `Composite score ${topTable.compositeScore}/100 with ${topTable.totalFantasyPoints.toLocaleString()} Fantasy Pts.`,
      });
    }
    const spenderTable = [...activeTeams].sort((a, b) => b.totalSpentLakhs - a.totalSpentLakhs)[0];
    if (spenderTable) {
      botAwards.push({
        title: 'Boldest Purse Deployment',
        teamName: spenderTable.teamName,
        personality: 'aggressive',
        reason: `Invested ${formatLakhs(spenderTable.totalSpentLakhs)} across ${spenderTable.squadCount} signings.`,
      });
    }
    if (mostDisciplinedTeam) {
      botAwards.push({
        title: 'Smartest Bargain Table',
        teamName: mostDisciplinedTeam.teamName,
        personality: 'value',
        reason: `Achieved ${mostDisciplinedTeam.budgetEfficiency}/100 purse efficiency.`,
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
    seasonWinner,
    seasonRunnerUp,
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
      const fantasyPoints = Math.round(
        runs * 0.085 + wickets * 3.1 + matches * 0.9 + Math.max(0, rating - 55) * 13.5,
      );
      const fanPulse = Math.min(100, Math.max(35, Math.round(rating * 0.9)));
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
    const fantasyPoints = Math.round(overallRating * 14 + starRating * 95);
    const fanPulse = Math.min(100, Math.max(35, Math.round(overallRating * 0.85 + starRating * 2)));

    players.push({
      id: `csv_${Date.now()}_${i}`,
      name,
      country,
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
