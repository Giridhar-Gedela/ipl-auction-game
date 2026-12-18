import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialTeams, FRANCHISE_TEMPLATES } from '../../shared/teams';
import { SAMPLE_PLAYERS } from '../../shared/samplePlayers';
import type { AuctionState, PurchaseRecord } from '../../shared/types';
import {
  CSV_TEMPLATE,
  DEFAULT_AUCTION_SETTINGS,
  GAME_FORMAT_PRESETS,
  SET_DISPLAY_ORDER,
  applyFormatPresetToSettings,
  buildNonRepeatingAuctionSequence,
  computeFinalAwards,
  computeSequenceHash,
  computeTeamWeakness,
  exportPlayersCsv,
  formatLakhs,
  getBidIncrementRules,
  getPlayerFanPulse,
  getPlayerFantasyPoints,
  getTradeReadiness,
  isPlayerOverseas,
  parsePlayersCsv,
  validateBid,
} from './rules';
import {
  computeBotMaxValuationLakhs,
  decideBotBid,
  evaluateBotTradeProposal,
} from './botEngine';
import {
  autoBuildTeamMatchPlan,
  computeLiveSeasonPointsTable,
  simulateT20Match,
} from './seasonSim';
import {
  CommentaryEngine,
  countTotalUniqueDialogues,
  getCommentaryBoothConfig,
  normalizeIntensity,
  sanitizeCensoredText,
} from './commentaryEngine';
import { getTeamLogoUrl, TEAM_LOGO_MAP, TEAM_LOGO_URLS } from '../utils/teamLogos';
import { PLAYER_IMAGE_MAP, getPlayerImageUrl } from '../utils/playerImages';
import { auctionManager } from '../../server/auctionManager';
import { store } from '../../server/store';

function createLiveState(player = SAMPLE_PLAYERS[0]): AuctionState {
  const now = Date.now();
  return {
    status: 'live',
    phase: 'bidding',
    currentPlayerIndex: 0,
    currentPlayer: player,
    currentBidLakhs: 0,
    highestBidderTeamId: null,
    highestBidderTeamCode: null,
    highestBidderName: null,
    bidCountOnCurrentPlayer: 0,
    distinctBiddersOnCurrentPlayer: [],
    phaseStartedAt: now,
    deadlineAt: now + 15000,
    remainingMsWhenPaused: null,
    unsoldPlayerIds: [],
    lastEventMessage: null,
    sequenceId: 1,
  };
}

test('formatLakhs formats lakhs and crores accurately', () => {
  assert.equal(formatLakhs(20), '₹20 L');
  assert.equal(formatLakhs(50), '₹50 L');
  assert.equal(formatLakhs(100), '₹1 Cr');
  assert.equal(formatLakhs(12000), '₹120 Cr');
  assert.equal(formatLakhs(1550), '₹15.5 Cr');
});

test('validateBid enforces ₹120 Cr starting purse, self-outbid, and minimum increment', () => {
  const teams = createInitialTeams(12000);
  teams[0].ownerType = 'human';
  teams[0].ownerName = 'Owner1';
  const state = createLiveState(SAMPLE_PLAYERS[0]); // Base 200L

  // Too low for opening bid
  const lowRes = validateBid({
    team: teams[0],
    player: SAMPLE_PLAYERS[0],
    bidAmountLakhs: 100,
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
  });
  assert.equal(lowRes.valid, false);

  // Valid opening bid
  const okRes = validateBid({
    team: teams[0],
    player: SAMPLE_PLAYERS[0],
    bidAmountLakhs: 200,
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
  });
  assert.equal(okRes.valid, true);

  // Cannot outbid self
  state.highestBidderTeamId = teams[0].id;
  state.currentBidLakhs = 200;
  const selfRes = validateBid({
    team: teams[0],
    player: SAMPLE_PLAYERS[0],
    bidAmountLakhs: 220,
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
  });
  assert.equal(selfRes.valid, false);

  // Insufficient purse rejection
  teams[1].ownerType = 'human';
  teams[1].purseLakhs = 210;
  const poorRes = validateBid({
    team: teams[1],
    player: SAMPLE_PLAYERS[0],
    bidAmountLakhs: 220,
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
  });
  assert.equal(poorRes.valid, false);
  assert.match(poorRes.reason ?? '', /Insufficient purse/i);
});

test('validateBid removes star caps by default and allows all players under budget while keeping optional purse/overseas caps', () => {
  assert.equal(DEFAULT_AUCTION_SETTINGS.enableFiveStarCap, false);
  assert.equal(DEFAULT_AUCTION_SETTINGS.enableTwoStarCap, false);
  assert.equal(DEFAULT_AUCTION_SETTINGS.enable25CrCap, false);
  assert.equal(DEFAULT_AUCTION_SETTINGS.enable15CrCap, false);
  assert.equal(DEFAULT_AUCTION_SETTINGS.enableAutoBid, true);
  assert.equal(DEFAULT_AUCTION_SETTINGS.enableWeaknessAssist, true);
  assert.equal(DEFAULT_AUCTION_SETTINGS.aiDifficulty, 'medium');

  const teams = createInitialTeams(12000);
  teams[0].ownerType = 'human';
  const twoStarPlayer = SAMPLE_PLAYERS.find((p) => p.starRating === 2 && !isPlayerOverseas(p)) ?? SAMPLE_PLAYERS.find((p) => p.starRating === 2)!;
  const fiveStarPlayer = SAMPLE_PLAYERS.find((p) => p.starRating === 5)!;
  const overseasPlayer = SAMPLE_PLAYERS.find((p) => isPlayerOverseas(p))!;

  const strictSpendSettings = {
    ...DEFAULT_AUCTION_SETTINGS,
    enable25CrCap: true,
    enable15CrCap: true,
    enableTwoStarCap: true,
    maxTwoStarPlayers: 2,
    enableFiveStarCap: true,
    maxFiveStarPlayers: 2,
  };

  const purchases: PurchaseRecord[] = [
    {
      id: 'pur1',
      roomId: 'r1',
      playerId: 'x1',
      player: fiveStarPlayer,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 2600,
      isBot: false,
      purchasedAt: 1,
    },
    {
      id: 'pur2',
      roomId: 'r1',
      playerId: 'x2',
      player: fiveStarPlayer,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 1600,
      isBot: false,
      purchasedAt: 2,
    },
    {
      id: 'pur3',
      roomId: 'r1',
      playerId: 'x3',
      player: { ...fiveStarPlayer, starRating: 4 },
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 1500,
      isBot: false,
      purchasedAt: 3,
    },
    {
      id: 'pur4',
      roomId: 'r1',
      playerId: 'x4',
      player: twoStarPlayer,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 40,
      isBot: false,
      purchasedAt: 4,
    },
    {
      id: 'pur5',
      roomId: 'r1',
      playerId: 'x5',
      player: twoStarPlayer,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 50,
      isBot: false,
      purchasedAt: 5,
    },
  ];

  const state = createLiveState(fiveStarPlayer);
  state.currentBidLakhs = 2480;
  state.highestBidderTeamId = teams[1].id;

  // With DEFAULT_AUCTION_SETTINGS, 25Cr/15Cr/star caps are OFF so bidder can bid freely under budget
  assert.equal(
    validateBid({
      team: teams[0],
      player: fiveStarPlayer,
      bidAmountLakhs: 2500,
      auctionState: state,
      settings: DEFAULT_AUCTION_SETTINGS,
      purchases,
    }).valid,
    true,
  );

  // Explicit opt-in spend caps reject 2nd 25Cr+ and 4th 15Cr+
  const r25 = validateBid({
    team: teams[0],
    player: fiveStarPlayer,
    bidAmountLakhs: 2500,
    auctionState: state,
    settings: strictSpendSettings,
    purchases,
  });
  assert.equal(r25.valid, false);
  assert.match(r25.reason ?? '', /25 Cr/i);

  state.currentBidLakhs = 1480;
  const r15 = validateBid({
    team: teams[0],
    player: fiveStarPlayer,
    bidAmountLakhs: 1500,
    auctionState: state,
    settings: strictSpendSettings,
    purchases,
  });
  assert.equal(r15.valid, false);
  assert.match(r15.reason ?? '', /15 Cr/i);

  // Star caps are completely removed — even with legacy flags true, bidding on 2-star or 5-star players passes!
  const state2 = createLiveState(twoStarPlayer);
  assert.equal(
    validateBid({
      team: teams[0],
      player: twoStarPlayer,
      bidAmountLakhs: twoStarPlayer.basePriceLakhs,
      auctionState: state2,
      settings: strictSpendSettings,
      purchases,
    }).valid,
    true,
  );

  const state5 = createLiveState(fiveStarPlayer);
  assert.equal(
    validateBid({
      team: teams[0],
      player: fiveStarPlayer,
      bidAmountLakhs: fiveStarPlayer.basePriceLakhs,
      auctionState: state5,
      settings: strictSpendSettings,
      purchases: [purchases[0], purchases[1]],
    }).valid,
    true,
  );

  // Reject overseas bid when maxOverseas cap is reached
  const osPurchases: PurchaseRecord[] = Array.from({ length: 4 }, (_, idx) => ({
    id: `os_${idx}`,
    roomId: 'r1',
    playerId: `os_p_${idx}`,
    player: overseasPlayer,
    teamId: teams[0].id,
    teamCode: teams[0].code,
    teamName: teams[0].name,
    priceLakhs: 200,
    isBot: false,
    purchasedAt: idx + 10,
  }));
  const rOs = validateBid({
    team: teams[0],
    player: overseasPlayer,
    bidAmountLakhs: overseasPlayer.basePriceLakhs,
    auctionState: createLiveState(overseasPlayer),
    settings: applyFormatPresetToSettings(DEFAULT_AUCTION_SETTINGS, 'playing_xi'),
    purchases: osPurchases,
  });
  assert.equal(rOs.valid, false);
  assert.match(rOs.reason ?? '', /Overseas cap/i);
});

test('Bot engine respects personalities: Budget Miser rejects ₹10 Cr war while Panic Buyer waits until final 2s', () => {
  const teams = createInitialTeams(12000);
  teams[0].ownerType = 'bot';
  teams[0].botProfile = {
    personality: 'budget_miser',
    difficulty: 'medium',
    thinkingDelayMs: 900,
  };
  teams[1].ownerType = 'bot';
  teams[1].botProfile = {
    personality: 'panic_buyer',
    difficulty: 'medium',
    thinkingDelayMs: 900,
  };

  const star = SAMPLE_PLAYERS[0];
  const state = createLiveState(star);
  state.currentBidLakhs = 1000; // ₹10 Cr
  state.highestBidderTeamId = teams[2].id;

  const miserDecision = decideBotBid({
    team: teams[0],
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
    nowMs: state.phaseStartedAt + 1000,
    rng: () => 0.5,
  });
  assert.equal(miserDecision.shouldBid, false);

  // Panic Buyer early in timer should hold back when rng < 0.88
  const panicEarly = decideBotBid({
    team: teams[1],
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
    nowMs: state.deadlineAt - 10000,
    rng: () => 0.2,
  });
  assert.equal(panicEarly.shouldBid, false);

  // Panic Buyer inside final 2s fires bid using strict stepped rule (>=2 Cr -> +20L)
  const panicLate = decideBotBid({
    team: teams[1],
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
    nowMs: state.deadlineAt - 1200,
    rng: () => 0.2,
  });
  assert.equal(panicLate.shouldBid, true);
  assert.equal(panicLate.amountLakhs, 1020);
});

test('Base-price stepped increments replace custom bids and bots never inflate ordinary players to ₹34 Cr', () => {
  const teams = createInitialTeams(12000);
  teams[0].ownerType = 'human';
  teams[1].ownerType = 'bot';
  teams[1].botProfile = {
    personality: 'taklu_uncle',
    difficulty: 'master',
    thinkingDelayMs: 900,
  };
  teams[2].ownerType = 'bot';
  teams[2].botProfile = {
    personality: 'fanboy',
    difficulty: 'master',
    thinkingDelayMs: 900,
  };

  // Strict stepped tiers: <1 Cr -> 5L only, 1-2 Cr -> 10L only, 2 Cr+ -> 20L only
  const emergingRules = getBidIncrementRules(30, 30, false);
  assert.equal(emergingRules.minStep, 5);
  assert.deepEqual(emergingRules.allowedSteps, [5]);
  const midRules = getBidIncrementRules(100, 120, false);
  assert.equal(midRules.minStep, 10);
  assert.deepEqual(midRules.allowedSteps, [10]);
  const marqueeRules = getBidIncrementRules(200, 220, false);
  assert.equal(marqueeRules.minStep, 20);
  assert.deepEqual(marqueeRules.allowedSteps, [20]);

  const lowPlayer = SAMPLE_PLAYERS.find((p) => p.basePriceLakhs <= 50 && p.starRating <= 2) ?? {
    ...SAMPLE_PLAYERS[SAMPLE_PLAYERS.length - 1],
    basePriceLakhs: 30,
    starRating: 2 as const,
    overallRating: 75,
    fairPriceCr: 14.2,
  };

  const state = createLiveState(lowPlayer);
  // Opening at exact base works
  assert.equal(
    validateBid({
      team: teams[0],
      player: lowPlayer,
      bidAmountLakhs: lowPlayer.basePriceLakhs,
      auctionState: state,
      settings: DEFAULT_AUCTION_SETTINGS,
      purchases: [],
    }).valid,
    true,
  );
  // Arbitrary custom opening bid rejected
  const customOpen = validateBid({
    team: teams[0],
    player: lowPlayer,
    bidAmountLakhs: lowPlayer.basePriceLakhs + 7,
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
  });
  assert.equal(customOpen.valid, false);

  state.currentBidLakhs = 30;
  state.highestBidderTeamId = teams[1].id;
  // +5L works
  assert.equal(
    validateBid({
      team: teams[0],
      player: lowPlayer,
      bidAmountLakhs: 35,
      auctionState: state,
      settings: DEFAULT_AUCTION_SETTINGS,
      purchases: [],
    }).valid,
    true,
  );
  // Arbitrary custom raise (+13L) rejected
  assert.equal(
    validateBid({
      team: teams[0],
      player: lowPlayer,
      bidAmountLakhs: 43,
      auctionState: state,
      settings: DEFAULT_AUCTION_SETTINGS,
      purchases: [],
    }).valid,
    false,
  );

  // Even with inflated outlier fairPriceCr, master bots must cap ordinary/uncapped players far below ₹34 Cr
  const inflatedOrdinary = {
    ...lowPlayer,
    basePriceLakhs: 30,
    overallRating: 76,
    starRating: 2 as const,
    fairPriceCr: 14.2,
    fanPulse: 9.8,
  };
  const takluCap = computeBotMaxValuationLakhs({
    team: teams[1],
    player: inflatedOrdinary,
    purchases: [],
    settings: DEFAULT_AUCTION_SETTINGS,
    rng: () => 0.99,
  });
  const fanboyCap = computeBotMaxValuationLakhs({
    team: teams[2],
    player: inflatedOrdinary,
    purchases: [],
    settings: DEFAULT_AUCTION_SETTINGS,
    rng: () => 0.99,
  });
  assert.ok(takluCap <= 420, `Expected ordinary player bot cap <= 420L, got ${takluCap}`);
  assert.ok(fanboyCap <= 420, `Expected fanboy cap <= 420L on non-star, got ${fanboyCap}`);
});

test('Commentary engine enforces automatic language-mode booths, English Censored-only, Teluglish, and 17 scenarios', () => {
  assert.ok(countTotalUniqueDialogues() >= 180, 'Expected at least 180 unique dialogue entries');

  const engine = new CommentaryEngine();
  const baseCtx = {
    playerName: 'Vikramaditya Rao',
    teamName: 'Sunrisers Hyderabad',
    teamCode: 'SRH',
    bidAmountCr: '₹18 Cr',
    basePriceCr: '₹2 Cr',
    remainingBudgetCr: '₹80 Cr',
    bidderName: 'SRH Owner',
    squadCount: 15,
  };

  // 1. Telugu Censored -> strictly Kaushik + Hanuma Vihari, Teluglish only, zero guests
  const teluguCensored = engine.generateLines({
    eventType: 'ABOVE_20CR',
    context: baseCtx,
    language: 'telugu',
    intensity: 'censored',
    forceGuest: 'balayya', // even if forced, censored mode must ignore guests
  });
  assert.equal(teluguCensored.length, 2);
  assert.ok(teluguCensored.some((l) => l.speaker === 'kaushik' && l.speakerName === 'Kaushik'));
  assert.ok(teluguCensored.some((l) => l.speaker === 'vihari' && l.speakerName === 'Hanuma Vihari'));
  assert.equal(teluguCensored.some((l) => l.isGuest), false);
  for (const l of teluguCensored) {
    assert.equal(/[\u0C00-\u0C7F]/.test(l.text), false, 'Telugu commentary must be Teluglish only');
    assert.equal(/erripukaa|modda|lanjakodaka|dengai|dengudu/i.test(l.text), false);
  }

  // 2. Telugu Uncensored -> Munna Bhaiyya + Punju Prasad + optional Telugu guests (Balayya / comedy guests)
  const teluguUncensoredWithGuest = engine.generateLines({
    eventType: 'RECORD_PURCHASE',
    context: baseCtx,
    language: 'telugu',
    intensity: 'uncensored',
    forceGuest: 'balayya',
  });
  assert.equal(teluguUncensoredWithGuest.length, 3);
  assert.ok(teluguUncensoredWithGuest.some((l) => l.speaker === 'munna' && l.speakerName === 'Munna Bhaiyya'));
  assert.ok(teluguUncensoredWithGuest.some((l) => l.speaker === 'punju' && l.speakerName === 'Punju Prasad'));
  assert.ok(teluguUncensoredWithGuest.some((l) => l.speaker === 'balayya' && l.isGuest === true));
  for (const l of teluguUncensoredWithGuest) {
    assert.equal(/[\u0C00-\u0C7F]/.test(l.text), false, 'Uncensored Telugu must be Teluglish only');
  }

  // Critical events (GOING_ONCE / GOING_TWICE / PLAYER_ENTER / BASE_PRICE) must NEVER be interrupted by guests
  const criticalGoingTwice = engine.generateLines({
    eventType: 'GOING_TWICE',
    context: baseCtx,
    language: 'telugu',
    intensity: 'uncensored',
    forceGuest: 'balayya',
  });
  assert.equal(criticalGoingTwice.length, 2);
  assert.equal(criticalGoingTwice.some((l) => l.isGuest), false);

  // 3. Censored sanitizer exact prompt mappings
  assert.equal(sanitizeCensoredText('Nannu dengai manthraa!'), 'Nannu munchesaav manthraa!');
  assert.equal(sanitizeCensoredText('Erripukaa, em bidding ra!'), 'Ori verri bidding veerudaa!');
  assert.equal(sanitizeCensoredText('Dengudu bidding'), 'Dummu repina bidding!');
  assert.equal(sanitizeCensoredText('Pichhi naa kodakaa'), 'Ori verri auction veerudaa!');
  assert.equal(sanitizeCensoredText('Chavagottav'), 'Chukkalu choopinchaav');
  assert.equal(sanitizeCensoredText('Entiraa ee gola!'), 'Emayyaa ee raccha!');

  // 4. Hindi Censored & Uncensored -> Suresh Raina + Harbhajan Singh
  for (const mode of ['censored', 'uncensored'] as const) {
    const hindiLines = engine.generateLines({
      eventType: 'SOLD',
      context: baseCtx,
      language: 'hindi',
      intensity: mode,
    });
    assert.equal(hindiLines.length, 2);
    assert.ok(hindiLines.some((l) => l.speaker === 'raina' && l.speakerName === 'Suresh Raina'));
    assert.ok(hindiLines.some((l) => l.speaker === 'harbhajan' && l.speakerName === 'Harbhajan Singh'));
  }

  // 5. English -> Ravi Shastri + Harsha Bhogle, Censored ONLY (uncensored forced to censored)
  assert.equal(normalizeIntensity('uncensored', 'indian_english'), 'censored');
  assert.equal(getCommentaryBoothConfig('indian_english', 'uncensored').supportsUncensored, false);
  const engLines = engine.generateLines({
    eventType: 'SOLD',
    context: baseCtx,
    language: 'indian_english',
    intensity: 'uncensored',
  });
  assert.equal(engLines.length, 2);
  assert.ok(engLines.every((l) => l.intensity === 'censored'));
  assert.ok(engLines.some((l) => l.speaker === 'ravi' && l.speakerName === 'Ravi Shastri'));
  assert.ok(engLines.some((l) => l.speaker === 'harsha' && l.speakerName === 'Harsha Bhogle'));

  // 6. All 17 core auction scenarios produce non-empty lines
  const scenarios = [
    'PLAYER_ENTER',
    'BASE_PRICE',
    'FIRST_BID',
    'MULTIPLE_TEAMS',
    'AGGRESSIVE_BID',
    'BIDDING_WAR',
    'GOING_ONCE',
    'GOING_TWICE',
    'SOLD',
    'UNSOLD',
    'UNSOLD_STAR',
    'RECORD_PURCHASE',
    'ABOVE_VALUE',
    'PURSE_LOW',
    'BANKRUPTCY',
    'BOT_SURPRISE_BID',
    'LAST_MINUTE_BID',
    'SQUAD_COMPLETE',
  ] as const;
  for (const ev of scenarios) {
    const out = engine.generateLines({
      eventType: ev,
      context: baseCtx,
      language: 'telugu',
      intensity: 'censored',
    });
    assert.equal(out.length, 2, `Expected duo lines for ${ev}`);
  }
});

test('CSV import/export roundtrip and Final Awards report accuracy', () => {
  const parsed = parsePlayersCsv(CSV_TEMPLATE);
  assert.equal(parsed.players.length, 3);
  assert.equal(parsed.errors.length, 0);

  const exported = exportPlayersCsv(parsed.players);
  const reparsed = parsePlayersCsv(exported);
  assert.equal(reparsed.players.length, 3);
  assert.equal(reparsed.players[0].name, 'Sample Batter');

  const teams = createInitialTeams(12000);
  teams[0].ownerType = 'human';
  teams[0].ownerName = 'Human1';
  teams[0].purseLakhs = 9500;
  teams[1].ownerType = 'bot';
  teams[1].ownerName = 'MI Bot';
  teams[1].botProfile = { personality: 'taklu_uncle', difficulty: 'medium', thinkingDelayMs: 1000 };
  teams[1].purseLakhs = 11500;

  const purchases: PurchaseRecord[] = [
    {
      id: 'p1',
      roomId: 'r',
      playerId: SAMPLE_PLAYERS[0].id,
      player: SAMPLE_PLAYERS[0],
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 2500,
      isBot: false,
      purchasedAt: 10,
    },
    {
      id: 'p2',
      roomId: 'r',
      playerId: SAMPLE_PLAYERS[50].id,
      player: SAMPLE_PLAYERS[50],
      teamId: teams[1].id,
      teamCode: teams[1].code,
      teamName: teams[1].name,
      priceLakhs: 500,
      isBot: true,
      botPersonality: 'taklu_uncle',
      purchasedAt: 20,
    },
  ];

  const report = computeFinalAwards(teams, purchases, [SAMPLE_PLAYERS[2]]);
  assert.equal(report.mostExpensivePurchase?.priceLakhs, 2500);
  assert.equal(report.cheapestPurchase?.priceLakhs, 500);
  assert.equal(report.mostExpensiveUnsold?.id, SAMPLE_PLAYERS[2].id);
  assert.equal(report.leaderboard.length, 10);
});

test('Franchise templates contain all 10 official IPL teams and codes', () => {
  assert.equal(FRANCHISE_TEMPLATES.length, 10);
  assert.deepEqual(
    FRANCHISE_TEMPLATES.map((t) => `${t.name} (${t.code})`),
    [
      'Chennai Super Kings (CSK)',
      'Mumbai Indians (MI)',
      'Royal Challengers Bengaluru (RCB)',
      'Kolkata Knight Riders (KKR)',
      'Sunrisers Hyderabad (SRH)',
      'Rajasthan Royals (RR)',
      'Delhi Capitals (DC)',
      'Punjab Kings (PBKS)',
      'Gujarat Titans (GT)',
      'Lucknow Super Giants (LSG)',
    ],
  );
});

test('Centralized team logo map resolves all 10 IPL franchises to local WebP assets', () => {
  assert.equal(TEAM_LOGO_URLS.length, 10);
  for (const template of FRANCHISE_TEMPLATES) {
    const url = getTeamLogoUrl(template.code);
    assert.ok(url, `Missing logo URL for ${template.code}`);
    assert.equal(url, TEAM_LOGO_MAP[template.code]);
    assert.match(url, /^\/team-logos\/[a-z]+\.webp$/);
    assert.equal(getTeamLogoUrl(template.code.toLowerCase()), url);
  }
});

test('Bot Brain 2016-2026 dataset covers 342 players, real auction valuations, phase tags, sets & mapped portraits', () => {
  assert.ok(SAMPLE_PLAYERS.length >= 300, `Expected >= 300 players, got ${SAMPLE_PLAYERS.length}`);
  assert.equal(SAMPLE_PLAYERS.length, 342);

  const allowedBasePrices = new Set([30, 50, 75, 100, 150, 200]);
  const countsBySet = new Map<string, number>();

  for (const player of SAMPLE_PLAYERS) {
    assert.ok(player.setCode, `Missing setCode for ${player.name}`);
    countsBySet.set(player.setCode, (countsBySet.get(player.setCode) ?? 0) + 1);
    assert.ok(
      allowedBasePrices.has(player.basePriceLakhs),
      `Unexpected base price ${player.basePriceLakhs} for ${player.name}`,
    );
    assert.ok((player.fairPriceCr ?? 0) > 0, `Missing fairPriceCr for ${player.name}`);
    assert.ok(player.primaryBatPhase, `Missing primaryBatPhase for ${player.name}`);
    assert.ok(player.vsSpinTag, `Missing vsSpinTag for ${player.name}`);
    const fp = getPlayerFantasyPoints(player);
    assert.ok(fp >= 20 && fp <= 100, `Fantasy rating out of 0-100 range for ${player.name}: ${fp}`);
    const pulse = getPlayerFanPulse(player);
    assert.ok(pulse >= 0 && pulse <= 10, `Fan pulse out of 0-10 range for ${player.name}: ${pulse}`);

    if (PLAYER_IMAGE_MAP[player.id]) {
      const portraitUrl = getPlayerImageUrl(player);
      assert.ok(portraitUrl?.startsWith('/players/'), `Missing local portrait for ${player.name}`);
    }
  }

  for (const code of SET_DISPLAY_ORDER) {
    assert.ok((countsBySet.get(code) ?? 0) > 0, `Expected players in set ${code}`);
  }
});

test('Full-pool random auction sequence shuffles across all sets and never repeats blocked hash', () => {
  const firstRun = buildNonRepeatingAuctionSequence(SAMPLE_PLAYERS, []);
  assert.equal(firstRun.players.length, SAMPLE_PLAYERS.length);
  assert.equal(firstRun.sequenceHash, computeSequenceHash(firstRun.players));

  // Verify true cross-set randomness (not strictly locked to setOrder)
  let setOrderRegressions = 0;
  for (let i = 1; i < firstRun.players.length; i += 1) {
    if ((firstRun.players[i].setOrder ?? 99) < (firstRun.players[i - 1].setOrder ?? 99)) {
      setOrderRegressions += 1;
    }
  }
  assert.ok(setOrderRegressions > 10, `Expected full random mix across sets, got ${setOrderRegressions} transitions`);

  const secondRun = buildNonRepeatingAuctionSequence(SAMPLE_PLAYERS, [firstRun.sequenceHash]);
  assert.equal(secondRun.players.length, SAMPLE_PLAYERS.length);
  assert.notEqual(secondRun.sequenceHash, firstRun.sequenceHash);
});

test('Host stats visibility lock permits lobby edits and blocks changes once auction starts', () => {
  const host = { id: 'test_host_lock', username: 'TestHost', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Lock Verification Room',
    mode: 'solo',
    privacy: 'private',
    botCount: 9,
  });

  try {
    const lobbyUpdated = auctionManager.updateSettings(room.code, host.id, {
      showPlayerStatsDuringBidding: false,
    });
    assert.equal(lobbyUpdated.settings.showPlayerStatsDuringBidding, false);

    auctionManager.startAuction(room.code, host.id);

    assert.throws(
      () =>
        auctionManager.updateSettings(room.code, host.id, {
          showPlayerStatsDuringBidding: true,
        }),
      /locked once the auction has started/i,
    );
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('Final auction analysis builds 10-team 14-match IPL Points Table, Best Overall Winner, Hottest Franchise & Season Awards', () => {
  const teams = createInitialTeams(12000).map((t, i) => ({
    ...t,
    ownerType: i === 0 ? ('human' as const) : ('bot' as const),
    ownerName: i === 0 ? 'Tester' : `${t.code} Bot`,
    purseLakhs: 9500,
  }));

  const purchases: PurchaseRecord[] = teams.slice(0, 10).flatMap((team, idx) => {
    const p1 = SAMPLE_PLAYERS[idx];
    const p2 = SAMPLE_PLAYERS[20 + idx];
    return [
      {
        id: `sim_p1_${idx}`,
        roomId: 'sim',
        playerId: p1.id,
        player: p1,
        teamId: team.id,
        teamCode: team.code,
        teamName: team.name,
        priceLakhs: idx === 0 ? 300 : idx === 1 ? 2800 : 900 + idx * 50,
        isBot: idx > 0,
        purchasedAt: idx + 1,
      },
      {
        id: `sim_p2_${idx}`,
        roomId: 'sim',
        playerId: p2.id,
        player: p2,
        teamId: team.id,
        teamCode: team.code,
        teamName: team.name,
        priceLakhs: 400 + idx * 40,
        isBot: idx > 0,
        purchasedAt: idx + 20,
      },
    ];
  });

  const report = computeFinalAwards(teams, purchases, [SAMPLE_PLAYERS[250]]);
  assert.ok(report.bestOverallWinner);
  assert.ok(report.hottestFranchise);
  assert.ok(report.biggestSteal);
  assert.ok(report.worstOverpay);
  assert.ok(report.highestFantasySquad);
  assert.ok(report.hottestFanPulseSquad);
  assert.equal(report.fanPulseLeaderboard.length, 10);
  assert.equal(report.pointsTable.length, 10);

  let totalWins = 0;
  for (const row of report.pointsTable) {
    assert.equal(row.played, 14);
    assert.equal(row.won + row.lost, 14);
    assert.equal(row.points, row.won * 2);
    totalWins += row.won;
  }
  assert.equal(totalWins, 70);
});

test('Game Format Presets, Team Weakness 7-bucket analysis, Trade Evaluation & T20 Match Simulation', () => {
  assert.equal(GAME_FORMAT_PRESETS.playing_xi.maxSquadSize, 11);
  assert.equal(GAME_FORMAT_PRESETS.playing_xi.maxOverseas, 4);
  const xiSettings = applyFormatPresetToSettings(DEFAULT_AUCTION_SETTINGS, 'playing_xi');
  assert.equal(xiSettings.startingPurseLakhs, 9000);
  assert.equal(xiSettings.maxSquadSize, 11);

  const teams = createInitialTeams(12000).map((t, i) => ({
    ...t,
    ownerType: i === 0 ? ('human' as const) : ('bot' as const),
    ownerName: i === 0 ? 'Tester' : `${t.code} Bot`,
    botProfile:
      i === 0
        ? null
        : { personality: 'taklu_uncle' as const, difficulty: 'medium' as const, thinkingDelayMs: 900 },
  }));

  const usedIds = new Set<string>();
  const pickDistinct = (pred: (p: (typeof SAMPLE_PLAYERS)[number]) => boolean, count: number) => {
    const picked = SAMPLE_PLAYERS.filter((p) => !usedIds.has(p.id) && pred(p)).slice(0, count);
    picked.forEach((p) => usedIds.add(p.id));
    return picked;
  };

  const openers = pickDistinct((p) => p.primaryBatPhase === 'Opener' && p.role !== 'Wicketkeeper', 4);
  const keepers = pickDistinct((p) => p.role === 'Wicketkeeper', 2);
  const middles = pickDistinct((p) => p.role === 'Batter', 4);
  const allRounders = pickDistinct((p) => p.role === 'All-Rounder', 4);
  const pacers = pickDistinct((p) => p.role === 'Bowler' && p.bowlingDiscipline === 'Pace', 6);
  const spinners = pickDistinct((p) => p.role === 'Bowler' && p.bowlingDiscipline === 'Spin', 2);

  const squadA = [openers[0], openers[1], middles[0], middles[1], keepers[0], allRounders[0], allRounders[1], pacers[0], pacers[1], pacers[2], spinners[0]].filter(Boolean);
  const squadB = [openers[2], openers[3], middles[2], middles[3], keepers[1], allRounders[2], allRounders[3], pacers[3], pacers[4], pacers[5], spinners[1]].filter(Boolean);

  assert.equal(squadA.length, 11);
  assert.equal(squadB.length, 11);

  const purchases: PurchaseRecord[] = [
    ...squadA.map((p, idx) => ({
      id: `a_${idx}`,
      roomId: 'sim',
      playerId: p.id,
      player: p,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 400,
      isBot: false,
      purchasedAt: idx + 1,
    })),
    ...squadB.map((p, idx) => ({
      id: `b_${idx}`,
      roomId: 'sim',
      playerId: p.id,
      player: p,
      teamId: teams[1].id,
      teamCode: teams[1].code,
      teamName: teams[1].name,
      priceLakhs: 400,
      isBot: true,
      purchasedAt: idx + 20,
    })),
  ];

  const weaknessA = computeTeamWeakness(teams[0].id, purchases);
  assert.equal(weaknessA.slots.length, 7);
  assert.ok(weaknessA.totalHave >= 4);

  // Bot Trade evaluation rejects unfair rip-off offers
  const ripOffRes = evaluateBotTradeProposal({
    proposal: {
      id: 'tr_bad',
      fromTeamId: teams[0].id,
      toTeamId: teams[1].id,
      offerPlayerIds: [],
      requestPlayerIds: [squadB[0].id],
      offerCashLakhs: 30,
      requestCashLakhs: 0,
      status: 'pending',
      createdAt: Date.now(),
    },
    botTeam: teams[1],
    otherTeam: teams[0],
    purchases,
    settings: DEFAULT_AUCTION_SETTINGS,
  });
  assert.equal(ripOffRes.accept, false);

  // T20 Simulation + Live Points Table
  const playerMap = new Map(SAMPLE_PLAYERS.map((p) => [p.id, p]));
  const homePlan = autoBuildTeamMatchPlan(teams[0].id, purchases);
  const awayPlan = autoBuildTeamMatchPlan(teams[1].id, purchases);
  assert.equal(homePlan.xiPlayerIds.length, 11);
  assert.equal(homePlan.bowlingOvers.length, 20);

  const fixture = simulateT20Match({
    fixture: {
      id: 'm_test_1',
      matchNumber: 1,
      stage: 'league',
      label: 'Match 1',
      venue: 'Wankhede Stadium, Mumbai',
      pitchNote: 'True bounce',
      homeTeamId: teams[0].id,
      awayTeamId: teams[1].id,
      played: false,
    },
    homeTeam: teams[0],
    awayTeam: teams[1],
    homePlan,
    awayPlan,
    playerMap,
  });
  assert.equal(fixture.played, true);
  assert.ok(fixture.innings1 && fixture.innings2);
  assert.ok(fixture.innings1.runs > 0);
  assert.ok(fixture.playerOfTheMatchName);

  const table = computeLiveSeasonPointsTable(teams.slice(0, 2), [fixture], purchases);
  assert.equal(table[0].played, 1);
  assert.equal(table[0].won + table[0].lost, 1);
});

test('auctionManager fastForwardCurrent settles lot and setAutoBidTarget registers auto-bid', () => {
  const host = { id: 'test_host_ff', username: 'FFHost', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'FastForward Room',
    mode: 'solo',
    privacy: 'private',
    botCount: 9,
  });

  try {
    auctionManager.startAuction(room.code, host.id);
    const myTeam = room.teams.find((t) => t.ownerUserId === host.id)!;
    const nextUp = room.players[1];

    const updated = auctionManager.setAutoBidTarget(room.code, host.id, myTeam.id, nextUp.id, 1200);
    assert.equal(updated.autoBidTargets?.length, 1);
    assert.equal(updated.autoBidTargets?.[0].maxLakhs, 1200);

    const firstId = room.auctionState.currentPlayer!.id;
    const seqBefore = room.auctionState.sequenceId;
    const afterFf = auctionManager.fastForwardCurrent(room.code, host.id);
    assert.ok(afterFf.auctionState.sequenceId > seqBefore);
    assert.ok(
      afterFf.auctionState.phase === 'unsold' ||
        afterFf.auctionState.phase === 'sold' ||
        afterFf.auctionState.currentPlayer?.id !== firstId,
    );
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('Dataset maps real former franchises and auctionManager executes full 2-step IPL RTM lifecycle', () => {
  const kohli = SAMPLE_PLAYERS.find((p) => p.name === 'Virat Kohli');
  const dhoni = SAMPLE_PLAYERS.find((p) => p.name === 'MS Dhoni');
  const rohit = SAMPLE_PLAYERS.find((p) => p.name === 'Rohit Sharma');
  const narine = SAMPLE_PLAYERS.find((p) => p.name === 'Sunil Narine');
  assert.equal(kohli?.previousTeamCode, 'RCB');
  assert.equal(dhoni?.previousTeamCode, 'CSK');
  assert.equal(rohit?.previousTeamCode, 'MI');
  assert.equal(narine?.previousTeamCode, 'KKR');
  assert.ok(dhoni && kohli);

  const userCsk = { id: 'rtm_u_csk', username: 'CSKHost', isGuest: true };
  const userMi = { id: 'rtm_u_mi', username: 'MIPlayer', isGuest: true };

  const room = auctionManager.createRoom({
    user: userCsk,
    name: 'RTM Test Room',
    mode: 'multiplayer',
    privacy: 'private',
    selectedTeamId: 'team_csk',
    botCount: 0,
    settings: { enableRtmCards: true, rtmCardsPerTeam: 2 },
    players: [dhoni, kohli, rohit!, narine!],
  });

  try {
    auctionManager.joinRoom(room.code, userMi);
    auctionManager.selectHumanTeam(room.code, userMi, 'team_mi');
    auctionManager.startAuction(room.code, userCsk.id);

    // Force current player to MS Dhoni (CSK former player) at ₹9.8 Cr leading by RCB -> MI steps +20L to ₹10 Cr
    room.auctionState.currentPlayer = dhoni;
    room.auctionState.currentPlayerIndex = 0;
    room.auctionState.phase = 'bidding';
    room.auctionState.highestBidderTeamId = 'team_rcb';
    room.auctionState.currentBidLakhs = 980;

    // MI bids ₹10 Cr for MS Dhoni (+20L allowed step)
    auctionManager.placeBid({
      roomCode: room.code,
      teamId: 'team_mi',
      amountLakhs: 1000,
      actorUserId: userMi.id,
      isBot: false,
    });

    // Hammer falls -> enters rtm_pending (ask_former for CSK)
    const rtmAsked = auctionManager.fastForwardCurrent(room.code, userCsk.id);
    assert.equal(rtmAsked.auctionState.phase, 'rtm_pending');
    assert.equal(rtmAsked.auctionState.rtmState?.stage, 'ask_former');
    assert.equal(rtmAsked.auctionState.rtmState?.formerTeamCode, 'CSK');
    assert.equal(rtmAsked.auctionState.rtmState?.winnerTeamCode, 'MI');

    // Winner cannot hijack former team's RTM trigger
    assert.throws(
      () => auctionManager.respondRtm(room.code, userMi.id, { action: 'match' }),
      /Only CSK/i,
    );

    // 1. CSK triggers RTM -> ask_winner_counter for MI
    const afterMatch1 = auctionManager.respondRtm(room.code, userCsk.id, { action: 'match' });
    assert.equal(afterMatch1.auctionState.phase, 'rtm_pending');
    assert.equal(afterMatch1.auctionState.rtmState?.stage, 'ask_winner_counter');

    // Arbitrary custom RTM counter-bid is rejected
    assert.throws(
      () =>
        auctionManager.respondRtm(room.code, userMi.id, {
          action: 'counter',
          counterBidLakhs: 1015,
        }),
      /step|at least/i,
    );

    // 2. MI exercises single final raise (+20 L allowed step) to ₹10.2 Cr -> ask_former_final for CSK
    const afterCounter = auctionManager.respondRtm(room.code, userMi.id, {
      action: 'counter',
      counterBidLakhs: 1020,
    });
    assert.equal(afterCounter.auctionState.phase, 'rtm_pending');
    assert.equal(afterCounter.auctionState.rtmState?.stage, 'ask_former_final');
    assert.equal(afterCounter.auctionState.rtmState?.counterBidLakhs, 1020);

    // 3. CSK matches final ₹10.2 Cr -> SOLD via RTM, 1 RTM card spent
    const afterFinalMatch = auctionManager.respondRtm(room.code, userCsk.id, { action: 'match' });
    assert.equal(afterFinalMatch.auctionState.phase, 'sold');
    assert.equal(afterFinalMatch.auctionState.rtmState, null);

    const cskTeam = afterFinalMatch.teams.find((t) => t.id === 'team_csk')!;
    assert.equal(cskTeam.rtmCardsLeft, 1);
    assert.equal(cskTeam.purseLakhs, 12000 - 1020);
    const dhoniPurchase = afterFinalMatch.purchases.find((p) => p.playerId === dhoni.id)!;
    assert.equal(dhoniPurchase.teamId, 'team_csk');
    assert.equal(dhoniPurchase.priceLakhs, 1020);
    assert.equal(dhoniPurchase.isRtm, true);

    // Test Walk Away path: CSK (1 RTM left) buys Rohit (MI former), MI declines on ask_former_final -> MI keeps 2 RTMs
    afterFinalMatch.auctionState.currentPlayer = rohit!;
    afterFinalMatch.auctionState.phase = 'bidding';
    afterFinalMatch.auctionState.highestBidderTeamId = 'team_rcb';
    afterFinalMatch.auctionState.currentBidLakhs = 980;

    auctionManager.placeBid({
      roomCode: room.code,
      teamId: 'team_csk',
      amountLakhs: 1000,
      actorUserId: userCsk.id,
      isBot: false,
    });
    auctionManager.fastForwardCurrent(room.code, userCsk.id);
    auctionManager.respondRtm(room.code, userMi.id, { action: 'match' });
    auctionManager.respondRtm(room.code, userCsk.id, { action: 'counter', counterBidLakhs: 1020 });
    const afterWalkAway = auctionManager.respondRtm(room.code, userMi.id, { action: 'decline' });

    assert.equal(afterWalkAway.auctionState.phase, 'sold');
    const miTeam = afterWalkAway.teams.find((t) => t.id === 'team_mi')!;
    assert.equal(miTeam.rtmCardsLeft, 2, 'Walk away should not consume an RTM card');
    const rohitPurchase = afterWalkAway.purchases.find((p) => p.playerId === rohit!.id)!;
    assert.equal(rohitPurchase.teamId, 'team_csk');
    assert.equal(rohitPurchase.priceLakhs, 1020);
    assert.equal(Boolean(rohitPurchase.isRtm), false);

    // Test Season 2 transition stamps real previousTeamId from finished season
    const s2 = auctionManager.startNextSeason(room.code, userCsk.id, [dhoni.id]);
    const s2Csk = s2.teams.find((t) => t.id === 'team_csk')!;
    assert.equal(s2Csk.rtmCardsLeft, 4); // 5 - 1 retained
    const rohitInS2 = s2.players.find((p) => p.id === rohit!.id);
    assert.equal(rohitInS2?.previousTeamId, 'team_csk');
    assert.equal(rohitInS2?.previousTeamCode, 'CSK');
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('Bid timer resets to 5s only when <=5s remain, and AI franchises use real owner names', () => {
  const host = { id: 'timer_u_host', username: 'TimerHost', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Timer & Real Owner Room',
    mode: 'solo',
    privacy: 'private',
    selectedTeamId: 'team_rcb',
    botCount: 9,
    settings: { timerSeconds: 15 },
  });

  try {
    const srh = room.teams.find((t) => t.code === 'SRH')!;
    const kkr = room.teams.find((t) => t.code === 'KKR')!;
    assert.equal(srh.ownerName, 'Kavya Maran');
    assert.equal(kkr.ownerName, 'Shah Rukh Khan');

    auctionManager.startAuction(room.code, host.id);
    const current = room.auctionState.currentPlayer!;

    // When 11s remain (> 5s), placing a bid does not inflate back to 15s/10s
    room.auctionState.deadlineAt = Date.now() + 11_000;
    const afterEarly = auctionManager.placeBid({
      roomCode: room.code,
      teamId: 'team_rcb',
      amountLakhs: current.basePriceLakhs,
      actorUserId: host.id,
      isBot: false,
    });
    const remEarly = afterEarly.auctionState.deadlineAt - Date.now();
    assert.ok(remEarly <= 11_200 && remEarly > 9_000, `Expected ~11s remaining, got ${remEarly}ms`);

    // When <= 5s remain, placing a bid resets timer to 5s (5000ms) only
    afterEarly.auctionState.deadlineAt = Date.now() + 3_200;
    const nextStep = getBidIncrementRules(current.basePriceLakhs, current.basePriceLakhs).minStep;
    const afterLate = auctionManager.placeBid({
      roomCode: room.code,
      teamId: srh.id,
      amountLakhs: current.basePriceLakhs + nextStep,
      isBot: true,
    });
    const remLate = afterLate.auctionState.deadlineAt - Date.now();
    assert.ok(remLate <= 5_100 && remLate >= 4_700, `Expected 5s reset, got ${remLate}ms`);
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('AI toughness profiles scale valuations distinctly, and host auto-bid & target bookmarks work', () => {
  const star = SAMPLE_PLAYERS[0];
  const baseTeam = createInitialTeams(12000)[1];
  const valFor = (difficulty: 'easy' | 'medium' | 'hard' | 'master') =>
    computeBotMaxValuationLakhs({
      team: {
        ...baseTeam,
        ownerType: 'bot',
        botProfile: { personality: 'taklu_uncle', difficulty, thinkingDelayMs: 900 },
      },
      player: star,
      purchases: [],
      settings: { ...DEFAULT_AUCTION_SETTINGS, aiDifficulty: difficulty },
      rng: () => 0.5,
    });

  const vEasy = valFor('easy');
  const vMed = valFor('medium');
  const vHard = valFor('hard');
  const vMaster = valFor('master');
  assert.ok(vEasy < vMed, `Expected easy (${vEasy}) < medium (${vMed})`);
  assert.ok(vMed < vHard, `Expected medium (${vMed}) < hard (${vHard})`);
  assert.ok(vHard <= vMaster, `Expected hard (${vHard}) <= master (${vMaster})`);

  const host = { id: 'host_targets_ab', username: 'HostAB', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Host Controls Room',
    mode: 'multiplayer',
    privacy: 'private',
    selectedTeamId: 'team_csk',
    botCount: 0,
    settings: { enableAutoBid: false, enableWeaknessAssist: false, aiDifficulty: 'hard' },
  });

  try {
    auctionManager.startAuction(room.code, host.id);
    // Unclaimed teams silently receive real franchise owner names when host starts auction
    const srhAfterStart = room.teams.find((t) => t.code === 'SRH')!;
    assert.equal(srhAfterStart.ownerType, 'bot');
    assert.equal(srhAfterStart.ownerName, 'Kavya Maran');
    assert.equal(srhAfterStart.botProfile?.difficulty, 'hard');

    // Target bookmarking works for any player
    const pTarget = room.players[2];
    const r1 = auctionManager.toggleTargetPlayer(room.code, host.id, pTarget.id);
    assert.deepEqual(r1.room.targetPlayerIdsByUser?.[host.id], [pTarget.id]);
    const r2 = auctionManager.toggleTargetPlayer(room.code, host.id, pTarget.id);
    assert.deepEqual(r2.room.targetPlayerIdsByUser?.[host.id], []);

    // Host disabling Auto-Bid blocks human auto-bid ceilings
    assert.throws(
      () => auctionManager.setAutoBidTarget(room.code, host.id, 'team_csk', pTarget.id, 600),
      /disabled by the room host/i,
    );
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('createRoom without selectedTeamId leaves host unassigned until claimed', () => {
  const host = { id: 'host_no_preselect', username: 'HostFree', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Choose Inside Lobby',
    mode: 'solo',
    privacy: 'private',
    botCount: 0,
  });

  try {
    assert.equal(room.members[0]?.teamId, null);
    assert.equal(
      room.teams.some((t) => t.ownerType === 'human'),
      false,
      'Expected no team pre-selected when selectedTeamId is omitted',
    );
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('enterTradeWindow requires all active teams to meet minSquadSize', () => {
  const host = { id: 'host_trade_gate', username: 'TradeHost', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Trade Gate Room',
    mode: 'solo',
    privacy: 'private',
    selectedTeamId: 'team_csk',
    botCount: 1,
    settings: { gameFormat: 'playing_xi', minSquadSize: 11, soloBotCount: 1 },
  });

  try {
    auctionManager.startAuction(room.code, host.id);
    const activeTeams = room.teams.filter((t) => t.ownerType !== 'empty');
    assert.equal(activeTeams.length, 2);

    // Only fill first team to 11 players; second stays at 0
    for (let i = 0; i < 11; i++) {
      const p = room.players[i];
      room.purchases.push({
        id: `pur_gate_0_${i}`,
        roomId: room.id,
        playerId: p.id,
        player: p,
        teamId: activeTeams[0].id,
        teamCode: activeTeams[0].code,
        teamName: activeTeams[0].name,
        priceLakhs: p.basePriceLakhs,
        isBot: false,
        purchasedAt: Date.now(),
      });
    }

    const notReady = getTradeReadiness(room);
    assert.equal(notReady.ready, false);
    assert.equal(notReady.incompleteTeams.length, 1);
    assert.throws(
      () => auctionManager.enterTradeWindow(room.code, host.id),
      /Trade Window unlocks only after all teams buy at least 11 players/i,
    );

    // Now fill the second active team to 11 players
    for (let i = 0; i < 11; i++) {
      const p = room.players[15 + i];
      room.purchases.push({
        id: `pur_gate_1_${i}`,
        roomId: room.id,
        playerId: p.id,
        player: p,
        teamId: activeTeams[1].id,
        teamCode: activeTeams[1].code,
        teamName: activeTeams[1].name,
        priceLakhs: p.basePriceLakhs,
        isBot: true,
        purchasedAt: Date.now(),
      });
    }

    const ready = getTradeReadiness(room);
    assert.equal(ready.ready, true);
    const updated = auctionManager.enterTradeWindow(room.code, host.id);
    assert.equal(updated.auctionState.status, 'trade');
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('offline human player is temporarily played by bot and regains control on reconnect', () => {
  const host = { id: 'host_offline_test', username: 'HostLive', isGuest: true };
  const guest = { id: 'guest_offline_test', username: 'GuestAway', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Offline Bot Takeover',
    mode: 'multiplayer',
    privacy: 'private',
    selectedTeamId: 'team_csk',
    botCount: 0,
    settings: { aiManagersBid: false, timerSeconds: 10, soloBotCount: 1 },
  });

  try {
    auctionManager.joinRoom(room.code, guest);
    auctionManager.selectHumanTeam(room.code, guest, 'team_mi');
    auctionManager.startAuction(room.code, host.id);

    const conn = auctionManager.registerClient({ send: () => {}, readyState: 1 } as never, guest.id);
    auctionManager.joinClientToRoom(conn, room.code);
    assert.equal(room.teams.find((t) => t.id === 'team_mi')?.connected, true);

    // Host opens bid on lot 0, then guest drops offline
    const current = room.auctionState.currentPlayer!;
    auctionManager.placeBid({
      roomCode: room.code,
      teamId: 'team_csk',
      amountLakhs: current.basePriceLakhs,
      actorUserId: host.id,
      isBot: false,
    });
    auctionManager.unregisterClient(conn);

    const miAfterDrop = room.teams.find((t) => t.id === 'team_mi')!;
    assert.equal(miAfterDrop.ownerType, 'human');
    assert.equal(miAfterDrop.ownerUserId, guest.id);
    assert.equal(miAfterDrop.connected, false);

    // Bot takeover helper runs for MI even with aiManagersBid: false because guest is offline
    const canBotOutbid = (auctionManager as unknown as {
      canAnyBotOutbidNow: (r: typeof room) => boolean;
      runBotStep: (r: typeof room, now: number) => void;
    });
    assert.equal(canBotOutbid.canAnyBotOutbidNow(room), true);

    // Make sure MI wins if offline bid runs and reconnecting restores human control
    const connBack = auctionManager.registerClient({ send: () => {}, readyState: 1 } as never, guest.id);
    auctionManager.joinClientToRoom(connBack, room.code);
    assert.equal(room.teams.find((t) => t.id === 'team_mi')?.connected, true);
    auctionManager.unregisterClient(connBack);
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});



