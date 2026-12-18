import type {
  AuctionSettings,
  AuctionState,
  BotDifficulty,
  BotMemeEvent,
  BotPersonality,
  Player,
  PlayerRole,
  PurchaseRecord,
  RoomTeam,
  RtmState,
  TradeProposal,
} from '../../shared/types';
import {
  canTeamAffordPrice,
  computeTeamWeakness,
  formatLakhs,
  getBidIncrementRules,
  getMinReserveLakhsForTeam,
  getPlayerFairValueLakhs,
  getPlayerFanPulse,
  getTeamRestrictionCounts,
  isPlayerOverseas,
  validateBid,
} from './rules';

export interface BotBidDecision {
  shouldBid: boolean;
  amountLakhs?: number;
  reason?: string;
}

const DIFFICULTY_PROFILES: Record<
  BotDifficulty,
  {
    valMult: number;
    hardCapMult: number;
    eagerness: number;
    snipeChance: number;
    spoilerChance: number;
    rtmAffinity: number;
  }
> = {
  easy: {
    valMult: 0.68,
    hardCapMult: 0.72,
    eagerness: 0.34,
    snipeChance: 0.05,
    spoilerChance: 0.0,
    rtmAffinity: 0.92,
  },
  medium: {
    valMult: 0.95,
    hardCapMult: 0.95,
    eagerness: 0.54,
    snipeChance: 0.25,
    spoilerChance: 0.12,
    rtmAffinity: 1.06,
  },
  hard: {
    valMult: 1.12,
    hardCapMult: 1.08,
    eagerness: 0.72,
    snipeChance: 0.55,
    spoilerChance: 0.22,
    rtmAffinity: 1.15,
  },
  master: {
    valMult: 1.24,
    hardCapMult: 1.18,
    eagerness: 0.85,
    snipeChance: 0.72,
    spoilerChance: 0.3,
    rtmAffinity: 1.22,
  },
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

export function getNextStepIncrement(
  currentBidLakhs: number,
  hasHighestBidder: boolean,
  basePriceLakhs = 100,
  isRecallRound = false,
): number {
  if (!hasHighestBidder) return 0;
  return getBidIncrementRules(basePriceLakhs, currentBidLakhs, isRecallRound).minStep;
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

  const difficulty: BotDifficulty = profile.difficulty ?? settings.aiDifficulty ?? 'medium';
  const diffCfg = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES.medium;
  const roleCounts = getSquadRoleCounts(team.id, purchases);
  const counts = getTeamRestrictionCounts(team.id, purchases);
  const weakness = computeTeamWeakness(team.id, purchases);

  const reserveLakhs = getMinReserveLakhsForTeam(counts.squadCount, settings);
  const safeSpendCap = Math.max(0, team.purseLakhs - reserveLakhs);

  // Anchor historical fair price against rating & base price tier
  const rawFairLakhs = getPlayerFairValueLakhs(player);
  const ovr = player.overallRating;
  const tierAnchorCapLakhs =
    ovr >= 89
      ? 1950
      : ovr >= 84
        ? 1350
        : ovr >= 78
          ? 750
          : player.basePriceLakhs <= 50
            ? 320
            : 480;
  const fairLakhs = Math.min(rawFairLakhs, tierAnchorCapLakhs);
  const variance = 0.85 + rng() * 0.25; // 0.85..1.10 bounded spread

  // Scarcity multiplier: controlled bump if missing Wicketkeeper, Opener, or Death Bowler
  let scarcityMult = 1.0;
  const wkMissing = (weakness.slots.find((s) => s.key === 'keeper')?.have ?? 0) === 0;
  const openerMissing = (weakness.slots.find((s) => s.key === 'openers')?.have ?? 0) < 2;
  const deathMissing = (weakness.slots.find((s) => s.key === 'death')?.have ?? 0) < 2;

  if (wkMissing && player.role === 'Wicketkeeper') {
    scarcityMult = difficulty === 'easy' ? 1.08 : 1.24;
  } else if (openerMissing && player.primaryBatPhase === 'Opener') {
    scarcityMult = difficulty === 'easy' ? 1.06 : 1.18;
  } else if (deathMissing && player.primaryBowlPhase === 'Death') {
    scarcityMult = difficulty === 'easy' ? 1.06 : 1.2;
  } else {
    const targetByRole: Record<PlayerRole, number> = {
      Batter: 5,
      Bowler: 5,
      'All-Rounder': 3,
      Wicketkeeper: 2,
    };
    const roleNeed = Math.max(0, targetByRole[player.role] - roleCounts[player.role]);
    scarcityMult = roleNeed > 0 ? Math.min(1.16, 1 + roleNeed * 0.04) : 0.78;
  }

  const spent = team.startingPurseLakhs - team.purseLakhs;
  const spendFloor = Math.round(team.startingPurseLakhs * 0.75);
  const flushPurseBoost = counts.squadCount >= 8 && spent < spendFloor * 0.55 ? 1.1 : 1.0;

  const combinedMult = Math.min(
    1.42,
    Math.max(0.52, variance * scarcityMult * diffCfg.valMult * flushPurseBoost),
  );
  let valuation = fairLakhs * combinedMult;

  const personality: BotPersonality = profile.personality;
  const fanPulse = getPlayerFanPulse(player); // 0..10 scale

  if (personality === 'taklu_uncle') {
    const spoilerSpike = ovr >= 84 ? 1.08 + rng() * 0.14 : 0.88 + rng() * 0.2;
    valuation *= spoilerSpike;
    if (rng() < 0.18) valuation *= 0.65;
  } else if (personality === 'panic_buyer') {
    valuation *= 0.88 + rng() * 0.28;
  } else if (personality === 'budget_miser') {
    if (player.basePriceLakhs > 75) {
      valuation = Math.min(valuation * 0.5, player.basePriceLakhs + 40);
    } else if (player.basePriceLakhs <= 50) {
      valuation = Math.min(220, player.basePriceLakhs * (2.0 + rng() * 0.8));
    }
    valuation = Math.min(valuation, 450);
  } else if (personality === 'fanboy') {
    const isFavNat =
      profile.favoriteNationality &&
      player.country.toLowerCase() === profile.favoriteNationality.toLowerCase();
    const isFavRole = profile.favoriteRole && player.role === profile.favoriteRole;
    const isFavId = profile.favoritePlayerIds?.includes(player.id);
    if (
      (isFavId || fanPulse >= 9.0 || (isFavNat && ovr >= 89)) &&
      ovr >= 85
    ) {
      valuation = Math.max(valuation * 1.18, Math.round((1450 + rng() * 350) * diffCfg.valMult));
    } else if (isFavRole || isFavNat || fanPulse >= 8.2) {
      valuation *= 1.12;
    } else {
      valuation *= 0.84;
    }
  }

  // Tier ceiling + toughness multiplier while keeping ordinary players strictly capped
  const baseHardTierCap =
    ovr >= 90
      ? 2400
      : ovr >= 85
        ? 1750
        : ovr >= 79
          ? 1000
          : player.basePriceLakhs <= 50
            ? 420
            : 580;
  const hardTierCap =
    ovr < 79 && player.basePriceLakhs <= 50
      ? Math.min(420, Math.round(baseHardTierCap * diffCfg.hardCapMult))
      : Math.round(baseHardTierCap * diffCfg.hardCapMult);

  const minSquad = settings.minSquadSize ?? 11;
  const slotsLeftIncludingThis = Math.max(1, minSquad - counts.squadCount);
  const avgPerSlot = safeSpendCap / slotsLeftIncludingThis;
  const slotBudgetMultiplier =
    ovr >= 89 ? 4.4 : ovr >= 84 ? 3.4 : ovr >= 78 ? 2.4 : 1.65;
  const slotDisciplineCap =
    counts.squadCount >= minSquad - 1
      ? safeSpendCap
      : Math.max(player.basePriceLakhs * 2, Math.round(avgPerSlot * slotBudgetMultiplier));

  return Math.min(safeSpendCap, hardTierCap, slotDisciplineCap, Math.round(valuation));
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

  if (settings.aiManagersBid === false) {
    return { shouldBid: false, reason: 'AI bidding disabled by host' };
  }
  if (team.ownerType !== 'bot' || !team.botProfile) {
    return { shouldBid: false, reason: 'Not an AI team' };
  }
  if (
    (auctionState.status !== 'live' && auctionState.status !== 'recall') ||
    !auctionState.currentPlayer
  ) {
    return { shouldBid: false, reason: 'No active player' };
  }
  if (team.passedCurrentPlayer) {
    return { shouldBid: false, reason: 'Franchise already passed this player' };
  }
  if (auctionState.highestBidderTeamId === team.id) {
    return { shouldBid: false, reason: 'Already highest bidder' };
  }

  const player = auctionState.currentPlayer;
  const hasHighestBidder = auctionState.highestBidderTeamId !== null;
  const openBid = auctionState.isRecallRound
    ? Math.max(15, Math.round(player.basePriceLakhs / 2))
    : player.basePriceLakhs;
  const step = getNextStepIncrement(
    auctionState.currentBidLakhs,
    hasHighestBidder,
    player.basePriceLakhs,
    Boolean(auctionState.isRecallRound),
  );
  const proposedBidLakhs = hasHighestBidder ? auctionState.currentBidLakhs + step : openBid;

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
  const difficulty: BotDifficulty = team.botProfile.difficulty ?? settings.aiDifficulty ?? 'medium';
  const diffCfg = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES.medium;

  if (personality === 'panic_buyer') {
    const panicWindowMs = Math.min(2600, settings.timerSeconds * 1000 * 0.45);
    if (timeLeftMs > panicWindowMs && rng() < 0.88) {
      return { shouldBid: false, reason: 'Waiting for final 2 seconds' };
    }
  } else if (hasHighestBidder && timeLeftMs > 3200 && rng() < diffCfg.snipeChance * 0.65) {
    return { shouldBid: false, reason: 'Waiting for late clock window' };
  }

  const maxValuation = computeBotMaxValuationLakhs({
    team,
    player,
    purchases,
    settings,
    rng,
  });

  const spoilerTrigger =
    diffCfg.spoilerChance > 0 &&
    auctionState.bidCountOnCurrentPlayer >= 2 &&
    proposedBidLakhs < 1400 &&
    rng() < diffCfg.spoilerChance * (personality === 'taklu_uncle' ? 1.25 : 0.85);

  const effectiveCap = spoilerTrigger
    ? Math.min(team.purseLakhs, maxValuation + Math.min(80, Math.round(maxValuation * 0.12)))
    : maxValuation;

  if (proposedBidLakhs > effectiveCap) {
    return { shouldBid: false, reason: 'Price exceeds franchise valuation' };
  }

  const personalityFactor =
    personality === 'panic_buyer'
      ? 1.15
      : personality === 'taklu_uncle'
        ? 1.05
        : personality === 'budget_miser'
          ? 0.88
          : 1.0;
  const eagerness = Math.min(0.95, diffCfg.eagerness * personalityFactor);

  if (rng() > eagerness && timeLeftMs > 2300) {
    return { shouldBid: false, reason: 'Pacing delay' };
  }

  return {
    shouldBid: true,
    amountLakhs: proposedBidLakhs,
  };
}

export interface BotRtmDecision {
  action: 'match' | 'decline' | 'counter';
  counterBidLakhs?: number;
}

export function decideBotRtmAction(params: {
  rtmState: RtmState;
  botTeam: RoomTeam;
  player: Player;
  purchases: PurchaseRecord[];
  settings: AuctionSettings;
  rng?: () => number;
}): BotRtmDecision {
  const { rtmState, botTeam, player, purchases, settings } = params;
  const rng = params.rng ?? Math.random;

  if (botTeam.ownerType !== 'bot' || !botTeam.botProfile) {
    return { action: 'decline' };
  }

  const difficulty: BotDifficulty = botTeam.botProfile.difficulty ?? settings.aiDifficulty ?? 'medium';
  const diffCfg = DIFFICULTY_PROFILES[difficulty] ?? DIFFICULTY_PROFILES.medium;

  const baseValuation = computeBotMaxValuationLakhs({
    team: botTeam,
    player,
    purchases,
    settings,
    rng,
  });

  if (rtmState.stage === 'ask_former' || rtmState.stage === 'ask_former_final') {
    const targetPrice =
      rtmState.stage === 'ask_former_final'
        ? (rtmState.counterBidLakhs ?? rtmState.matchedBidLakhs)
        : rtmState.matchedBidLakhs;

    const affordCheck = canTeamAffordPrice({
      team: botTeam,
      player,
      priceLakhs: targetPrice,
      settings,
      purchases,
    });
    if (!affordCheck.valid || (botTeam.rtmCardsLeft ?? 0) <= 0) {
      return { action: 'decline' };
    }

    const affinityMult = player.overallRating >= 84 ? diffCfg.rtmAffinity + 0.06 : diffCfg.rtmAffinity;
    const formerCap = Math.round(baseValuation * affinityMult);
    if (targetPrice <= formerCap) {
      return { action: 'match' };
    }
    return { action: 'decline' };
  }

  if (rtmState.stage === 'ask_winner_counter') {
    const stepRules = getBidIncrementRules(player.basePriceLakhs, rtmState.matchedBidLakhs);
    const counterBidLakhs = rtmState.matchedBidLakhs + stepRules.minStep;

    const affordCheck = canTeamAffordPrice({
      team: botTeam,
      player,
      priceLakhs: counterBidLakhs,
      settings,
      purchases,
    });
    if (!affordCheck.valid) {
      return { action: 'decline' };
    }

    const counterMult = difficulty === 'easy' ? 0.94 : difficulty === 'master' ? 1.16 : 1.06;
    if (counterBidLakhs <= Math.round(baseValuation * counterMult)) {
      return { action: 'counter', counterBidLakhs };
    }
    return { action: 'decline' };
  }

  return { action: 'decline' };
}

export function classifySaleMeme(params: {
  player: Player;
  priceLakhs: number;
  winnerTeam?: RoomTeam;
  distinctBidderCount: number;
  sold: boolean;
}): BotMemeEvent | null {
  const { player, priceLakhs, winnerTeam, distinctBidderCount, sold } = params;
  const now = Date.now();

  if (!sold) {
    if (player.overallRating >= 83) {
      return {
        id: `meme_${now}_${player.id}`,
        type: 'unsold',
        headline: 'STUNNED SILENCE IN THE ROOM',
        caption: `${player.name} (${formatLakhs(player.basePriceLakhs)} base) went UNSOLD. Recall round calling!`,
        playerName: player.name,
        createdAt: now,
      };
    }
    return null;
  }

  if (!winnerTeam) return null;
  const fairLakhs = getPlayerFairValueLakhs(player);
  const ratio = priceLakhs / Math.max(30, fairLakhs);

  if (ratio >= 1.48 && priceLakhs >= 800) {
    return {
      id: `meme_${now}_${player.id}`,
      type: 'overpay',
      headline: `${winnerTeam.code} JUST BROKE THE BANK`,
      caption: `Paid ${formatLakhs(priceLakhs)} for ${player.name} (fair value ~${formatLakhs(fairLakhs)}). Rival war room in splits!`,
      teamCode: winnerTeam.code,
      playerName: player.name,
      priceLakhs,
      createdAt: now,
    };
  }

  if (ratio <= 0.62 && player.overallRating >= 82) {
    return {
      id: `meme_${now}_${player.id}`,
      type: 'steal',
      headline: `DAYLIGHT ROBBERY BY ${winnerTeam.code}`,
      caption: `Snagged ${player.name} (${player.overallRating} OVR) for just ${formatLakhs(priceLakhs)}!`,
      teamCode: winnerTeam.code,
      playerName: player.name,
      priceLakhs,
      createdAt: now,
    };
  }

  if (distinctBidderCount >= 4 && priceLakhs >= 1000) {
    return {
      id: `meme_${now}_${player.id}`,
      type: 'inflator',
      headline: 'PRICE INFLATOR CHAOS',
      caption: `${distinctBidderCount} paddles drove ${player.name} to ${formatLakhs(priceLakhs)} before ${winnerTeam.code} blinked last.`,
      teamCode: winnerTeam.code,
      playerName: player.name,
      priceLakhs,
      createdAt: now,
    };
  }

  return null;
}

export function evaluateBotTradeProposal(params: {
  proposal: TradeProposal;
  botTeam: RoomTeam;
  otherTeam: RoomTeam;
  purchases: PurchaseRecord[];
  settings: AuctionSettings;
}): { accept: boolean; reason: string } {
  const { proposal, botTeam, otherTeam, purchases, settings } = params;
  const maxOs = settings.maxOverseas ?? 8;

  const botCounts = getTeamRestrictionCounts(botTeam.id, purchases);
  const otherCounts = getTeamRestrictionCounts(otherTeam.id, purchases);

  const incomingPlayers = purchases
    .filter((p) => proposal.offerPlayerIds.includes(p.playerId) && p.teamId === otherTeam.id)
    .map((p) => p.player);
  const outgoingPlayers = purchases
    .filter((p) => proposal.requestPlayerIds.includes(p.playerId) && p.teamId === botTeam.id)
    .map((p) => p.player);

  if (incomingPlayers.length === 0 && proposal.offerCashLakhs <= 0) {
    return { accept: false, reason: 'Offer includes nothing of value.' };
  }

  // Check overseas & squad size legality after trade for both teams
  const botOsDelta =
    incomingPlayers.filter(isPlayerOverseas).length -
    outgoingPlayers.filter(isPlayerOverseas).length;
  const otherOsDelta = -botOsDelta;

  if (botCounts.overseasCount + botOsDelta > maxOs) {
    return { accept: false, reason: `${botTeam.code} would exceed ${maxOs} overseas cap.` };
  }
  if (otherCounts.overseasCount + otherOsDelta > maxOs) {
    return { accept: false, reason: `${otherTeam.code} would exceed ${maxOs} overseas cap.` };
  }

  const botNewSize = botCounts.squadCount + incomingPlayers.length - outgoingPlayers.length;
  const otherNewSize = otherCounts.squadCount + outgoingPlayers.length - incomingPlayers.length;
  if (botNewSize > settings.maxSquadSize || otherNewSize > settings.maxSquadSize) {
    return { accept: false, reason: 'Trade breaches maximum squad size.' };
  }
  if (otherTeam.purseLakhs + proposal.requestCashLakhs - proposal.offerCashLakhs < 0) {
    return { accept: false, reason: `${otherTeam.code} lacks purse for cash balance.` };
  }
  if (botTeam.purseLakhs + proposal.offerCashLakhs - proposal.requestCashLakhs < 0) {
    return { accept: false, reason: `${botTeam.code} lacks purse for requested cash.` };
  }

  const weaknessBefore = computeTeamWeakness(botTeam.id, purchases);
  const simulatedPurchases = purchases
    .filter((p) => !proposal.requestPlayerIds.includes(p.playerId))
    .map((p) =>
      proposal.offerPlayerIds.includes(p.playerId)
        ? { ...p, teamId: botTeam.id, teamCode: botTeam.code, teamName: botTeam.name }
        : p,
    );
  const weaknessAfter = computeTeamWeakness(botTeam.id, simulatedPurchases);
  const gapImprovement = weaknessAfter.totalHave - weaknessBefore.totalHave;

  const incomingValue =
    incomingPlayers.reduce((s, p) => s + getPlayerFairValueLakhs(p), 0) +
    proposal.offerCashLakhs;
  const outgoingValue =
    outgoingPlayers.reduce((s, p) => s + getPlayerFairValueLakhs(p), 0) +
    proposal.requestCashLakhs;

  const adjustedRatio = (incomingValue + gapImprovement * 120) / Math.max(50, outgoingValue);

  if (adjustedRatio >= 0.94) {
    return {
      accept: true,
      reason:
        gapImprovement > 0
          ? `${botTeam.code} accepted — fills key squad gap.`
          : `${botTeam.code} accepted — fair value trade.`,
    };
  }

  return {
    accept: false,
    reason: `${botTeam.code} declined — wants stronger player value or purse compensation.`,
  };
}
