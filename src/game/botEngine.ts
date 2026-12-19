import type {
  AuctionDropoutTag,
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
  getFormatLimits,
  getMinBidIncrementLakhs,
  getTeamRestrictionCounts,
  isPlayerOverseas,
  validateBid,
} from './rules';

export interface BotBidDecision {
  shouldBid: boolean;
  amountLakhs?: number;
  reason?: string;
  dropoutTag?: AuctionDropoutTag;
}

const DIFFICULTY_MULTIPLIER: Record<BotDifficulty, number> = {
  easy: 0.92,
  medium: 1.0,
  hard: 1.06,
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

function getSquadSlotCounts(teamId: string, purchases: PurchaseRecord[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const p of purchases) {
    if (p.teamId !== teamId) continue;
    const slot = p.player.primarySquadSlot ?? derivePrimarySquadSlot(p.player);
    counts[slot] = (counts[slot] ?? 0) + 1;
  }
  return counts;
}

function derivePrimarySquadSlot(player: Player): string {
  if (player.primarySquadSlot) return player.primarySquadSlot;
  if (player.role === 'Wicketkeeper') return 'keeper';
  if (player.role === 'All-Rounder') return 'all_rounder';
  if (player.role === 'Bowler') return 'bowler';
  const pos = (player.position ?? '').toLowerCase();
  if (pos.includes('open')) return 'opener';
  if (pos.includes('lower') || pos.includes('finish')) return 'finisher';
  return 'middle_order';
}

function getPlayerPricingCr(player: Player) {
  const basePriceCr =
    typeof player.basePriceCr === 'number' && player.basePriceCr > 0
      ? player.basePriceCr
      : Math.max(0.2, player.basePriceLakhs / 100);
  const ovr = Math.max(55, Math.min(99, player.overallRating));
  const fallbackFair =
    ovr >= 91
      ? 12 + (ovr - 91) * 1.1
      : ovr >= 85
        ? 5.5 + (ovr - 85) * 0.9
        : ovr >= 78
          ? 2 + (ovr - 78) * 0.45
          : Math.max(basePriceCr, 0.5 + (ovr - 65) * 0.12);
  const fairMarketValueCr =
    typeof player.fairMarketValueCr === 'number' && player.fairMarketValueCr > 0
      ? player.fairMarketValueCr
      : Math.max(basePriceCr, Math.round(fallbackFair * 100) / 100);
  const minExpectedPriceCr =
    typeof player.minExpectedPriceCr === 'number' && player.minExpectedPriceCr > 0
      ? player.minExpectedPriceCr
      : Math.max(basePriceCr, Math.round(fairMarketValueCr * 0.65 * 100) / 100);
  const maxAiBidCapCr =
    typeof player.maxAiBidCapCr === 'number' && player.maxAiBidCapCr > 0
      ? player.maxAiBidCapCr
      : Math.max(minExpectedPriceCr, Math.round(fairMarketValueCr * 1.38 * 100) / 100);
  const priceVolatilityFactor =
    typeof player.priceVolatilityFactor === 'number' && player.priceVolatilityFactor >= 0
      ? player.priceVolatilityFactor
      : 0.28;
  const aiBaseInterestProb =
    typeof player.aiBaseInterestProb === 'number' && player.aiBaseInterestProb > 0
      ? player.aiBaseInterestProb
      : 0.52;
  const expectedCompetingTeams =
    typeof player.expectedCompetingTeams === 'number' && player.expectedCompetingTeams > 0
      ? player.expectedCompetingTeams
      : 3;
  const needWeightWhenMissingRole =
    typeof player.needWeightWhenMissingRole === 'number' && player.needWeightWhenMissingRole > 0
      ? player.needWeightWhenMissingRole
      : 1.24;
  const needWeightWhenRoleFilled =
    typeof player.needWeightWhenRoleFilled === 'number' && player.needWeightWhenRoleFilled > 0
      ? player.needWeightWhenRoleFilled
      : 0.68;
  const valuePerCroreScore =
    typeof player.valuePerCroreScore === 'number' && player.valuePerCroreScore > 0
      ? player.valuePerCroreScore
      : ovr / Math.max(0.5, fairMarketValueCr);

  return {
    basePriceCr,
    fairMarketValueCr,
    minExpectedPriceCr,
    maxAiBidCapCr,
    priceVolatilityFactor,
    aiBaseInterestProb,
    expectedCompetingTeams,
    needWeightWhenMissingRole,
    needWeightWhenRoleFilled,
    valuePerCroreScore,
  };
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
 * Computes a realistic, market-bounded maximum valuation (in Lakhs) for a bot
 * using the model-ready v2 formula, clamped strictly to [basePriceCr, maxAiBidCapCr].
 */
export function computeBotMaxValuationLakhs(params: {
  team: RoomTeam;
  player: Player;
  purchases: PurchaseRecord[];
  settings: AuctionSettings;
  activeBiddersCount?: number;
  currentBidLakhs?: number;
  rng?: () => number;
}): number {
  const { team, player, purchases, settings } = params;
  const profile = team.botProfile;
  if (!profile) return 0;

  const limits = getFormatLimits(settings);
  const { squadCount, overseasCount } = getTeamRestrictionCounts(team.id, purchases);
  const slotsLeft = Math.max(1, limits.maxSquadSize - squadCount);

  if (squadCount >= limits.maxSquadSize) return 0;
  if (isPlayerOverseas(player) && overseasCount >= limits.maxOverseas) return 0;

  const pricing = getPlayerPricingCr(player);
  const roleCounts = getSquadRoleCounts(team.id, purchases);
  const slotCounts = getSquadSlotCounts(team.id, purchases);
  const slot = derivePrimarySquadSlot(player);
  const lackingSlot = (slotCounts[slot] ?? 0) === 0;
  const lackingRole = roleCounts[player.role] < 2;
  const needMultiplier =
    lackingSlot || lackingRole
      ? pricing.needWeightWhenMissingRole
      : pricing.needWeightWhenRoleFilled;

  const remainingPurseCr = team.purseLakhs / 100;
  const purseSafetyFactor = Math.min(1, remainingPurseCr / Math.max(1, slotsLeft * 1.5));

  const activeBidders = params.activeBiddersCount ?? 0;
  const rivalPressure = activeBidders >= pricing.expectedCompetingTeams ? 0.85 : 1.0;

  const personality: BotPersonality = profile.personality;
  const isRtmThreat =
    player.rtmThreatFlag === 1 &&
    player.rtmTeam &&
    player.rtmTeam.toUpperCase() !== team.code.toUpperCase();

  let rtmAdjustment = 1.0;
  if (isRtmThreat) {
    rtmAdjustment = personality === 'taklu_uncle' ? 1.05 : 0.92;
  } else if (personality === 'taklu_uncle' && activeBidders >= 1) {
    rtmAdjustment = 1.05;
  }

  const teamRng =
    params.rng ??
    (() => deterministicUnitSeed(`${team.id}:${player.id}:${personality}`));
  const u = teamRng();
  const noiseSpread = pricing.priceVolatilityFactor * 0.3;
  const noise = 1 - noiseSpread + u * (noiseSpread * 2);

  const diffMult = DIFFICULTY_MULTIPLIER[profile.difficulty] ?? 1.0;
  const rawMax =
    pricing.fairMarketValueCr *
    needMultiplier *
    purseSafetyFactor *
    rivalPressure *
    rtmAdjustment *
    noise *
    diffMult;

  let botMaxBidCr = Math.min(pricing.maxAiBidCapCr, Math.max(pricing.basePriceCr, rawMax));

  // Floor protection: prevent marquee/high-rating lots from stalling far below min_expected_price_cr
  const currentBidCr = (params.currentBidLakhs ?? 0) / 100;
  if (
    currentBidCr < pricing.minExpectedPriceCr &&
    (lackingSlot || lackingRole || player.playerDemand === 'Very High (Marquee)') &&
    remainingPurseCr >= pricing.minExpectedPriceCr + Math.max(0, slotsLeft - 1) * 0.5
  ) {
    botMaxBidCr = Math.max(
      botMaxBidCr,
      Math.min(pricing.maxAiBidCapCr, pricing.minExpectedPriceCr * 1.04),
    );
  }

  // Price Inflator (taklu_uncle) drops out fast once above fairMarketValueCr * 1.15
  if (personality === 'taklu_uncle' && currentBidCr > pricing.fairMarketValueCr * 1.15) {
    botMaxBidCr = Math.min(botMaxBidCr, pricing.fairMarketValueCr * 1.15);
  }

  // Enforce Purse Reserve rule: remainingPurse >= (slotsLeft - 1) * 0.5 Cr
  const purseReserveCr = Math.max(0, slotsLeft - 1) * 0.5;
  const maxSpendableCr = Math.max(0, remainingPurseCr - purseReserveCr);

  // Absolute ceiling protection: never above maxAiBidCapCr or spendable reserve cap
  const finalCapCr = Math.min(pricing.maxAiBidCapCr, botMaxBidCr, maxSpendableCr);
  return Math.max(0, Math.round(finalCapCr * 100));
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
  const limits = getFormatLimits(settings);
  const { squadCount, overseasCount } = getTeamRestrictionCounts(team.id, purchases);
  const slotsLeft = Math.max(0, limits.maxSquadSize - squadCount);
  const isOS = isPlayerOverseas(player);

  // 1a. Squad & Overseas Limits
  if (squadCount >= limits.maxSquadSize) {
    return { shouldBid: false, reason: 'Squad size limit reached', dropoutTag: 'Budget Cap' };
  }
  if (isOS && overseasCount >= limits.maxOverseas) {
    return { shouldBid: false, reason: 'Overseas squad cap reached', dropoutTag: 'Overseas Cap' };
  }

  const hasHighestBidder = auctionState.highestBidderTeamId !== null;
  const step = hasHighestBidder
    ? getMinBidIncrementLakhs(auctionState.currentBidLakhs, player.basePriceLakhs)
    : 0;
  const proposedBidLakhs = hasHighestBidder
    ? auctionState.currentBidLakhs + step
    : player.basePriceLakhs;

  // Validate against hard auction rules first
  const validation = validateBid({
    team,
    player,
    bidAmountLakhs: proposedBidLakhs,
    auctionState,
    settings,
    purchases,
  });
  if (!validation.valid) {
    const tag: AuctionDropoutTag = isOS && validation.reason?.toLowerCase().includes('overseas')
      ? 'Overseas Cap'
      : 'Budget Cap';
    return { shouldBid: false, reason: validation.reason, dropoutTag: tag };
  }

  const proposedBidCr = proposedBidLakhs / 100;
  const currentBidCr = auctionState.currentBidLakhs / 100;
  const remainingPurseCr = team.purseLakhs / 100;
  const pricing = getPlayerPricingCr(player);

  // Absolute ceiling protection: never bid above player.maxAiBidCapCr
  if (proposedBidCr > pricing.maxAiBidCapCr) {
    return {
      shouldBid: false,
      reason: 'Exceeds max AI bid cap',
      dropoutTag: 'Max Value Reached',
    };
  }

  // 1b. Purse Reserve Rule: remainingPurse after bid must be >= (slotsLeft - 1) * 0.5 Cr
  const reserveNeededCr = Math.max(0, slotsLeft - 1) * 0.5;
  if (remainingPurseCr - proposedBidCr < reserveNeededCr) {
    return {
      shouldBid: false,
      reason: 'Purse reserve rule triggered',
      dropoutTag: 'Budget Cap',
    };
  }

  const roleCounts = getSquadRoleCounts(team.id, purchases);
  const slotCounts = getSquadSlotCounts(team.id, purchases);
  const slot = derivePrimarySquadSlot(player);
  const lackingSlot = (slotCounts[slot] ?? 0) === 0;
  const lackingRole = roleCounts[player.role] < 2;
  const hasCriticalGap = roleCounts.Wicketkeeper === 0 && player.role === 'Wicketkeeper'
    || roleCounts['All-Rounder'] < 2 && player.role === 'All-Rounder';
  const needMultiplier =
    lackingSlot || lackingRole
      ? pricing.needWeightWhenMissingRole
      : pricing.needWeightWhenRoleFilled;

  const personality = team.botProfile.personality;
  const activeBidders = auctionState.distinctBiddersOnCurrentPlayer.length;
  const isFormerTeamMatch =
    Boolean(player.team2026OrLastPlayed) &&
    player.team2026OrLastPlayed!.toUpperCase() === team.code.toUpperCase();
  const isRtmThreat =
    player.rtmThreatFlag === 1 &&
    Boolean(player.rtmTeam) &&
    player.rtmTeam!.toUpperCase() !== team.code.toUpperCase();

  // Floor protection: keep bidding interest alive when below min_expected_price_cr
  const underFloor = currentBidCr < pricing.minExpectedPriceCr;

  // 1c. Interest Gate (deterministic per team+player unless custom rng provided)
  const interestSeed =
    params.rng !== undefined
      ? rng()
      : deterministicUnitSeed(`${team.id}:${player.id}:interest`);
  const fanboyBoost = personality === 'fanboy' && isFormerTeamMatch ? 0.14 : 0;
  const interestThreshold = Math.min(0.98, pricing.aiBaseInterestProb * needMultiplier + fanboyBoost);
  if (!hasCriticalGap && !underFloor && interestSeed >= interestThreshold) {
    return {
      shouldBid: false,
      reason: 'Low interest for current squad balance',
      dropoutTag: !lackingSlot && !lackingRole ? 'Role Filled' : 'Max Value Reached',
    };
  }

  // 1d. Rival Cap: sharply reduce entry probability once competing teams hit expected_competing_teams
  if (activeBidders >= pricing.expectedCompetingTeams && !lackingSlot && !hasCriticalGap) {
    const isAlreadyInvolved = auctionState.distinctBiddersOnCurrentPlayer.includes(team.id);
    if (!isAlreadyInvolved && rng() < 0.82) {
      return {
        shouldBid: false,
        reason: 'Competing team limit reached',
        dropoutTag: isRtmThreat ? 'RTM Threat' : 'Max Value Reached',
      };
    }
  }

  // 2. Dynamic Valuation & Guardrails
  const botMaxLakhs = computeBotMaxValuationLakhs({
    team,
    player,
    purchases,
    settings,
    activeBiddersCount: activeBidders,
    currentBidLakhs: auctionState.currentBidLakhs,
  });

  if (proposedBidLakhs > botMaxLakhs) {
    const dropoutTag: AuctionDropoutTag = isRtmThreat
      ? 'RTM Threat'
      : !lackingSlot && !lackingRole
        ? 'Role Filled'
        : 'Max Value Reached';
    return {
      shouldBid: false,
      reason: 'Price exceeds team valuation cap',
      dropoutTag,
    };
  }

  // Budget Miser only bids aggressively when valuePerCroreScore is high or bid < fairMarketValueCr
  if (
    personality === 'budget_miser' &&
    currentBidCr >= pricing.fairMarketValueCr &&
    pricing.valuePerCroreScore < 18 &&
    !hasCriticalGap
  ) {
    return {
      shouldBid: false,
      reason: 'Budget miser skipping low-value lot',
      dropoutTag: 'Max Value Reached',
    };
  }

  const timeLeftMs = auctionState.deadlineAt - nowMs;

  // Panic Buyer raises faster when slotsLeft <= 5 and a required primary slot is still empty
  if (personality === 'panic_buyer') {
    const urgentPanic = slotsLeft <= 5 && lackingSlot;
    if (!urgentPanic) {
      const panicWindowMs = Math.min(2600, settings.timerSeconds * 1000 * 0.45);
      if (timeLeftMs > panicWindowMs && rng() < 0.78) {
        return { shouldBid: false, reason: 'Waiting for late-clock window' };
      }
    }
  }

  // Price Inflator drops out fast once above fairMarketValueCr * 1.15
  if (personality === 'taklu_uncle' && proposedBidCr > pricing.fairMarketValueCr * 1.15) {
    return {
      shouldBid: false,
      reason: 'Price inflator exiting above 115% fair value',
      dropoutTag: isRtmThreat ? 'RTM Threat' : 'Max Value Reached',
    };
  }

  // Human-like reaction cadence
  const eagerness =
    personality === 'panic_buyer' && slotsLeft <= 5 && lackingSlot
      ? 0.92
      : personality === 'taklu_uncle'
        ? 0.62
        : personality === 'fanboy' && isFormerTeamMatch
          ? 0.74
          : personality === 'budget_miser'
            ? currentBidCr < pricing.fairMarketValueCr
              ? 0.68
              : 0.35
            : 0.56;

  if (rng() > eagerness && timeLeftMs > 2200) {
    return { shouldBid: false, reason: 'Evaluating counter bid' };
  }

  return {
    shouldBid: true,
    amountLakhs: proposedBidLakhs,
  };
}
