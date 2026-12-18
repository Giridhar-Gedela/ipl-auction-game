import type {
  AuctionSettings,
  AuctionState,
  BotDifficulty,
  BotPersonality,
  Player,
  PlayerRole,
  PurchaseRecord,
  RoomTeam,
} from '../../shared/types';
import {
  getMinBidIncrementLakhs,
  getPlayerFanPulse,
  getPlayerFantasyPoints,
  getTeamRestrictionCounts,
  isPlayerOverseas,
  validateBid,
} from './rules';

export interface BotBidDecision {
  shouldBid: boolean;
  amountLakhs?: number;
  reason?: string;
}

const DIFFICULTY_MULTIPLIER: Record<BotDifficulty, number> = {
  easy: 0.88,
  medium: 1.0,
  hard: 1.12,
};

const MAX_OVERSEAS_SQUAD = 8;

function getSquadRoleCounts(teamId: string, purchases: PurchaseRecord[]): Record<PlayerRole, number> {
  const counts: Record<PlayerRole, number> = {
    Batter: 0,
    Bowler: 0,
    'All-Rounder': 0,
    Wicketkeeper: 0,
  };
  for (const p of purchases) {
    if (p.teamId === teamId) {
      counts[p.player.role] += 1;
    }
  }
  return counts;
}

function deterministicUnitSeed(key: string): number {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) {
    h ^= key.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 0x100000000;
}

/**
 * Computes a realistic, human-like fair market cap (in Lakhs) for a lot.
 * Uses deterministic per-(team, player) variance so bots never randomly spike
 * valuations upward across repeated 250ms ticks.
 */
export function computeBotMaxValuationLakhs(params: {
  team: RoomTeam;
  player: Player;
  purchases: PurchaseRecord[];
  settings: AuctionSettings;
  rng?: () => number;
}): number {
  const { team, player, purchases, settings } = params;
  const profile = team.botProfile;
  if (!profile) return 0;

  const teamRng =
    params.rng ??
    (() => deterministicUnitSeed(`${team.id}:${player.id}:${profile.personality}`));
  const u1 = teamRng();
  const u2 = deterministicUnitSeed(`${player.id}:${team.id}:mood`);

  const diffMult = DIFFICULTY_MULTIPLIER[profile.difficulty] ?? 1.0;
  const roleCounts = getSquadRoleCounts(team.id, purchases);
  const { squadCount } = getTeamRestrictionCounts(team.id, purchases);
  const overseasCount = purchases.filter(
    (p) => p.teamId === team.id && isPlayerOverseas(p.player),
  ).length;

  // Hard IPL squad rule: max 8 overseas players
  if (isPlayerOverseas(player) && overseasCount >= MAX_OVERSEAS_SQUAD) {
    return 0;
  }

  // Need factor calibrated cleanly to target squad balance
  const targetByRole: Record<PlayerRole, number> = {
    Batter: Math.min(5, Math.ceil(settings.maxSquadSize * 0.28)),
    Bowler: Math.min(5, Math.ceil(settings.maxSquadSize * 0.28)),
    'All-Rounder': Math.min(4, Math.ceil(settings.maxSquadSize * 0.18)),
    Wicketkeeper: 2,
  };
  const roleNeed = Math.max(0, targetByRole[player.role] - roleCounts[player.role]);
  const needBonus = roleNeed > 0 ? 1 + Math.min(3, roleNeed) * 0.08 : 0.65;

  // Reserve purse cleanly for remaining minimum squad slots
  const targetMinSquad = Math.min(settings.maxSquadSize, 13);
  const remainingNeeded = Math.max(0, targetMinSquad - squadCount - 1);
  const reserveLakhs = remainingNeeded * 45;
  const safeSpendCap = Math.max(0, team.purseLakhs - reserveLakhs);

  // Calibrated IPL fair market curve based on overallRating, fantasyPoints, fanPulse, and basePrice
  const ovr = Math.max(55, Math.min(99, player.overallRating));
  let baseFairLakhs = 40;
  if (ovr >= 91) {
    baseFairLakhs = 1150 + (ovr - 91) * 140; // ₹11.5 Cr - ₹22.7 Cr ceiling before multipliers
  } else if (ovr >= 85) {
    baseFairLakhs = 550 + (ovr - 85) * 95; // ₹5.5 Cr - ₹10.25 Cr
  } else if (ovr >= 78) {
    baseFairLakhs = 180 + (ovr - 78) * 50; // ₹1.8 Cr - ₹4.8 Cr
  } else if (ovr >= 70) {
    baseFairLakhs = 55 + (ovr - 70) * 15; // ₹55 L - ₹1.6 Cr
  } else {
    baseFairLakhs = 30 + Math.max(0, ovr - 60) * 4; // ₹30 L - ₹70 L
  }

  // Anchor smoothly with player base price & performance metrics
  baseFairLakhs = Math.max(player.basePriceLakhs, Math.round(baseFairLakhs));
  const fp = getPlayerFantasyPoints(player);
  const fpFactor = Math.min(1.16, Math.max(0.86, fp / 1300));
  const fanPulse = getPlayerFanPulse(player);

  // Purse pacing: scale gently to starting purse format (₹60 Cr quick vs ₹90 Cr vs ₹120 Cr)
  const formatScale = Math.min(1.15, Math.max(0.55, settings.startingPurseLakhs / 12000));
  const purseHealthyFactor = Math.min(
    1.1,
    Math.max(0.45, team.purseLakhs / Math.max(1, team.startingPurseLakhs * 0.72)),
  );

  let valuation = baseFairLakhs * fpFactor * needBonus * formatScale * purseHealthyFactor;
  const personality: BotPersonality = profile.personality;

  if (personality === 'taklu_uncle') {
    // Active marquee competitor who occasionally walks away if bidding drags too high
    const spread = 0.88 + u1 * 0.28;
    valuation *= spread * diffMult;
    if (u2 < 0.22) {
      valuation *= 0.72;
    }
  } else if (personality === 'panic_buyer') {
    // Measured late-clock bidder with mild variance
    const spread = 0.84 + u1 * 0.3;
    valuation *= spread * diffMult;
  } else if (personality === 'budget_miser') {
    // Disciplined value hunter: refuses overpriced marquee wars, active on ₹30L-₹1Cr picks
    if (player.basePriceLakhs >= 150) {
      valuation = Math.min(valuation * 0.52, player.basePriceLakhs + 120);
    } else if (player.basePriceLakhs <= 75) {
      valuation = Math.min(260, player.basePriceLakhs * (1.8 + u1 * 1.1));
    }
    valuation = Math.min(valuation * diffMult, 650);
  } else if (personality === 'fanboy') {
    const isFavNat =
      profile.favoriteNationality &&
      player.country.toLowerCase() === profile.favoriteNationality.toLowerCase();
    const isFavRole = profile.favoriteRole && player.role === profile.favoriteRole;
    const isFavId = profile.favoritePlayerIds?.includes(player.id);
    if (isFavId || (isFavNat && ovr >= 88) || fanPulse >= 95) {
      valuation *= 1.18 + u1 * 0.14;
    } else if (isFavRole || isFavNat || fanPulse >= 86) {
      valuation *= 1.06 + u1 * 0.1;
    } else {
      valuation *= 0.84 + u1 * 0.12;
    }
    valuation *= diffMult;
  }

  // Soft realistic ceiling so ordinary players never inflate wildly and stars stay controlled
  const realisticHardCap =
    ovr >= 90 ? Math.round(2350 * formatScale) : ovr >= 82 ? Math.round(1350 * formatScale) : Math.round(600 * formatScale);

  return Math.min(safeSpendCap, realisticHardCap, Math.round(valuation));
}

export function decideBotBid(params: {
  team: RoomTeam;
  auctionState: AuctionState;
  settings: AuctionSettings;
  purchases: PurchaseRecord[];
  nowMs?: number;
  rng?: () => number;
}): BotBidDecision {
  const { team, auctionState, settings, purchases } = params;
  const nowMs = params.nowMs ?? Date.now();
  const rng = params.rng ?? Math.random;

  if (team.ownerType !== 'bot' || !team.botProfile) {
    return { shouldBid: false, reason: 'Not a bot team' };
  }
  if (auctionState.status !== 'live' || !auctionState.currentPlayer) {
    return { shouldBid: false, reason: 'No active player' };
  }
  if (team.passedCurrentPlayer) {
    return { shouldBid: false, reason: 'Already passed this player' };
  }
  if (auctionState.highestBidderTeamId === team.id) {
    return { shouldBid: false, reason: 'Already highest bidder' };
  }

  const player = auctionState.currentPlayer;
  const hasHighestBidder = auctionState.highestBidderTeamId !== null;
  const step = hasHighestBidder
    ? getMinBidIncrementLakhs(auctionState.currentBidLakhs, player.basePriceLakhs)
    : 0;
  const proposedBidLakhs = hasHighestBidder
    ? auctionState.currentBidLakhs + step
    : player.basePriceLakhs;

  // Validate against all hard auction rules & restrictions first
  const validation = validateBid({
    team,
    player,
    bidAmountLakhs: proposedBidLakhs,
    auctionState,
    settings,
    purchases,
  });

  if (!validation.valid) {
    return { shouldBid: false, reason: validation.reason };
  }

  const timeLeftMs = auctionState.deadlineAt - nowMs;
  const personality = team.botProfile.personality;

  // Tactical late-clock counter: waits until final ~2.4 seconds before bidding
  if (personality === 'panic_buyer') {
    const panicWindowMs = Math.min(2400, settings.timerSeconds * 1000 * 0.45);
    if (timeLeftMs > panicWindowMs && rng() < 0.88) {
      return { shouldBid: false, reason: 'Waiting for late-clock window' };
    }
  }

  const maxValuation = computeBotMaxValuationLakhs({
    team,
    player,
    purchases,
    settings,
  });

  if (proposedBidLakhs > maxValuation) {
    return { shouldBid: false, reason: 'Price exceeds team valuation cap' };
  }

  // Human-like reaction cadence so tables don't robotically insta-counter on every tick
  const eagerness =
    personality === 'taklu_uncle'
      ? 0.52
      : personality === 'panic_buyer'
        ? 0.82
        : personality === 'fanboy'
          ? 0.56
          : 0.44;

  if (rng() > eagerness && timeLeftMs > 2200) {
    return { shouldBid: false, reason: 'Evaluating counter bid' };
  }

  return {
    shouldBid: true,
    amountLakhs: proposedBidLakhs,
  };
}
