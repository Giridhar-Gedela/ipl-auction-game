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
import { getTeamRestrictionCounts, validateBid } from './rules';

export interface BotBidDecision {
  shouldBid: boolean;
  amountLakhs?: number;
  reason?: string;
}

const DIFFICULTY_MULTIPLIER: Record<BotDifficulty, number> = {
  easy: 0.85,
  medium: 1.0,
  hard: 1.18,
};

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

function getNextStepIncrement(currentBidLakhs: number, hasHighestBidder: boolean): number {
  if (!hasHighestBidder) return 0;
  if (currentBidLakhs < 200) return 20;
  if (currentBidLakhs < 800) return 50;
  return 100;
}

export function computeBotMaxValuationLakhs(params: {
  team: RoomTeam;
  player: Player;
  purchases: PurchaseRecord[];
  settings: AuctionSettings;
  rng?: () => number;
}): number {
  const { team, player, purchases, settings } = params;
  const rng = params.rng ?? Math.random;
  const profile = team.botProfile;
  if (!profile) return 0;

  const diffMult = DIFFICULTY_MULTIPLIER[profile.difficulty] ?? 1.0;
  const roleCounts = getSquadRoleCounts(team.id, purchases);
  const { squadCount } = getTeamRestrictionCounts(team.id, purchases);

  // Need factor: prioritize missing roles (especially Wicketkeeper & All-Rounder)
  const targetByRole: Record<PlayerRole, number> = {
    Batter: 5,
    Bowler: 5,
    'All-Rounder': 3,
    Wicketkeeper: 2,
  };
  const roleNeed = Math.max(0, targetByRole[player.role] - roleCounts[player.role]);
  const needBonus = roleNeed > 0 ? 1 + roleNeed * 0.12 : 0.72;

  // Preserve minimum purse per remaining unfilled slot (targeting ~12 players)
  const minTargetSquad = 11;
  const remainingNeeded = Math.max(0, minTargetSquad - squadCount - 1);
  const reserveLakhs = remainingNeeded * 30;
  const safeSpendCap = Math.max(0, team.purseLakhs - reserveLakhs);

  // Base intrinsic valuation from star rating, overall rating, Fantasy Points & Fan Pulse
  const starBaseVal: Record<number, number> = {
    1: 45,
    2: 95,
    3: 420,
    4: 950,
    5: 1550,
  };
  const fp = typeof player.fantasyPoints === 'number' ? player.fantasyPoints : player.overallRating * 14;
  const fpBoost = Math.min(1.22, Math.max(0.84, fp / 1250));
  const fanPulse = typeof player.fanPulse === 'number' ? player.fanPulse : player.overallRating;
  let valuation =
    (starBaseVal[player.starRating] ?? 100) *
    (player.overallRating / 84) *
    fpBoost *
    needBonus;

  const personality: BotPersonality = profile.personality;

  if (personality === 'taklu_uncle') {
    // Aggressive spoiler: loves inflating marquee/premium prices even if role isn't needed
    const spoilerSpike = player.starRating >= 4 ? 1.18 + rng() * 0.28 : 0.85 + rng() * 0.4;
    valuation *= spoilerSpike * diffMult;
    // Sometimes randomly decides to stop early as a bluff
    if (rng() < 0.18) {
      valuation *= 0.65;
    }
  } else if (personality === 'panic_buyer') {
    // Erratic last-second bidder, sometimes overpays wildly
    const chaos = 0.82 + rng() * 0.55;
    valuation *= chaos * diffMult;
  } else if (personality === 'budget_miser') {
    // Strictly prefers ₹30L-₹50L base prices and refuses to get dragged into high wars
    if (player.basePriceLakhs > 75) {
      valuation = Math.min(valuation * 0.45, player.basePriceLakhs + 25);
    } else if (player.basePriceLakhs <= 50) {
      valuation = Math.min(220, player.basePriceLakhs * (2.4 + rng() * 1.1));
    }
    valuation = Math.min(valuation * diffMult, 550);
  } else if (personality === 'fanboy') {
    const isFavNat =
      profile.favoriteNationality &&
      player.country.toLowerCase() === profile.favoriteNationality.toLowerCase();
    const isFavRole = profile.favoriteRole && player.role === profile.favoriteRole;
    const isFavId = profile.favoritePlayerIds?.includes(player.id);
    const isCrowdIcon = fanPulse >= 94;
    if (isFavId || isCrowdIcon || (isFavNat && player.starRating >= 5)) {
      valuation = Math.max(valuation * 1.38, 2200 + rng() * 300);
    } else if (isFavRole || isFavNat || fanPulse >= 86) {
      valuation *= 1.18;
    } else {
      valuation *= 0.84;
    }
    valuation *= diffMult;
  }

  return Math.min(safeSpendCap, Math.round(valuation));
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
    return { shouldBid: false, reason: 'Bot already passed this player' };
  }
  if (auctionState.highestBidderTeamId === team.id) {
    return { shouldBid: false, reason: 'Already highest bidder' };
  }

  const player = auctionState.currentPlayer;
  const hasHighestBidder = auctionState.highestBidderTeamId !== null;
  const step = getNextStepIncrement(auctionState.currentBidLakhs, hasHighestBidder);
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

  // Panic Buyer waits until final ~2.4 seconds (when total timer allows)
  if (personality === 'panic_buyer') {
    const panicWindowMs = Math.min(2400, settings.timerSeconds * 1000 * 0.45);
    if (timeLeftMs > panicWindowMs && rng() < 0.88) {
      return { shouldBid: false, reason: 'Panic Buyer waiting for final 2 seconds' };
    }
  }

  const maxValuation = computeBotMaxValuationLakhs({
    team,
    player,
    purchases,
    settings,
    rng,
  });

  // Taklu Uncle occasionally bumps a bid slightly above normal valuation if another bidder is hooked
  const effectiveCap =
    personality === 'taklu_uncle' &&
    auctionState.bidCountOnCurrentPlayer >= 2 &&
    proposedBidLakhs < 1400 &&
    rng() < 0.24
      ? Math.min(team.purseLakhs, maxValuation + 120)
      : maxValuation;

  if (proposedBidLakhs > effectiveCap) {
    return { shouldBid: false, reason: `Price exceeds ${personality} cap` };
  }

  // Natural pacing probability so all bots don't fire on the exact same 250ms tick
  const eagerness =
    personality === 'taklu_uncle'
      ? 0.54
      : personality === 'panic_buyer'
        ? 0.78
        : personality === 'fanboy'
          ? 0.58
          : 0.45;

  if (rng() > eagerness && timeLeftMs > 2200) {
    return { shouldBid: false, reason: 'Bot thinking delay' };
  }

  return {
    shouldBid: true,
    amountLakhs: proposedBidLakhs,
  };
}
