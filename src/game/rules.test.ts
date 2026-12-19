import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialTeams, FRANCHISE_TEMPLATES, getFranchiseOwnerName } from '../../shared/teams';
import { SAMPLE_PLAYERS } from '../../shared/samplePlayers';
import type { AuctionState, PurchaseRecord } from '../../shared/types';
import {
  AUCTION_FORMAT_PRESETS,
  CSV_TEMPLATE,
  DEFAULT_AUCTION_SETTINGS,
  DISPLAY_SET_ORDER,
  SET_DISPLAY_ORDER,
  buildNonRepeatingAuctionSequence,
  computeFinalAwards,
  computeSequenceHash,
  computeTeamWeakness,
  exportPlayersCsv,
  formatLakhs,
  getDisplaySetCode,
  getFormatLimits,
  getMinBidIncrementLakhs,
  getNextSteppedBidLakhs,
  getPlayerFanPulse,
  getPlayerFantasyPoints,
  getPlayerFormerTeamCode,
  isPlayerOverseas,
  parsePlayersCsv,
  validateBid,
  validateDraftPick,
  validateTradeSwap,
} from './rules';
import { computeBotMaxValuationLakhs, decideBotBid } from './botEngine';
import {
  CommentaryEngine,
  countTotalUniqueDialogues,
  getCommentaryBoothConfig,
  normalizeIntensity,
  sanitizeCensoredText,
} from './commentaryEngine';
import { getTeamLogoUrl, TEAM_LOGO_MAP, TEAM_LOGO_URLS } from '../utils/teamLogos';
import { getPlayerImageUrl } from '../utils/playerImages';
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
    bidAmountLakhs: 250,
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
    bidAmountLakhs: 300,
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
  });
  assert.equal(poorRes.valid, false);
  assert.match(poorRes.reason ?? '', /Insufficient purse/i);
});

test('validateBid enforces ₹25Cr+ max-1 and ₹15Cr+ max-3 caps without any star-rating cap', () => {
  const teams = createInitialTeams(12000);
  teams[0].ownerType = 'human';
  const depthPlayer = SAMPLE_PLAYERS.find((p) => p.basePriceLakhs <= 50) ?? SAMPLE_PLAYERS[200];
  const marqueePlayer = SAMPLE_PLAYERS.find((p) => p.basePriceLakhs >= 200) ?? SAMPLE_PLAYERS[0];

  const purchases: PurchaseRecord[] = [
    {
      id: 'pur1',
      roomId: 'r1',
      playerId: 'x1',
      player: marqueePlayer,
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
      player: marqueePlayer,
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
      player: marqueePlayer,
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
      player: depthPlayer,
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
      player: depthPlayer,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 50,
      isBot: false,
      purchasedAt: 5,
    },
  ];

  const state = createLiveState(marqueePlayer);
  state.currentBidLakhs = 2450;
  state.highestBidderTeamId = teams[1].id;

  const capsEnabled = {
    ...DEFAULT_AUCTION_SETTINGS,
    enable25CrCap: true,
    enable15CrCap: true,
  };

  // Reject 2nd ₹25 Cr+ player when cap explicitly enabled
  const r25 = validateBid({
    team: teams[0],
    player: marqueePlayer,
    bidAmountLakhs: 2500,
    auctionState: state,
    settings: capsEnabled,
    purchases,
  });
  assert.equal(r25.valid, false);
  assert.match(r25.reason ?? '', /25 Cr/i);

  // Reject 4th ₹15 Cr+ player when cap explicitly enabled
  state.currentBidLakhs = 1450;
  const r15 = validateBid({
    team: teams[0],
    player: marqueePlayer,
    bidAmountLakhs: 1500,
    auctionState: state,
    settings: capsEnabled,
    purchases,
  });
  assert.equal(r15.valid, false);
  assert.match(r15.reason ?? '', /15 Cr/i);

  // Star-rating cap removed completely: any depth player under budget can be bid freely
  const state2 = createLiveState(depthPlayer);
  const rDepth = validateBid({
    team: teams[0],
    player: depthPlayer,
    bidAmountLakhs: depthPlayer.basePriceLakhs,
    auctionState: state2,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases,
  });
  assert.equal(rDepth.valid, true);

  // Turning purse-tier caps OFF lets ₹25Cr+ / ₹15Cr+ pass
  const unrestricted = {
    ...DEFAULT_AUCTION_SETTINGS,
    enable25CrCap: false,
    enable15CrCap: false,
  };
  state.currentBidLakhs = 2450;
  assert.equal(
    validateBid({
      team: teams[0],
      player: marqueePlayer,
      bidAmountLakhs: 2500,
      auctionState: state,
      settings: unrestricted,
      purchases,
    }).valid,
    true,
  );
  state.currentBidLakhs = 1450;
  assert.equal(
    validateBid({
      team: teams[0],
      player: marqueePlayer,
      bidAmountLakhs: 1500,
      auctionState: state,
      settings: unrestricted,
      purchases,
    }).valid,
    true,
  );
});

test('AI valuation engine respects tactical styles: value desk rejects ₹10 Cr war while tactical late-counter waits until final 2s', () => {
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
  const aboveFairLakhs = Math.round(((star.fairMarketValueCr ?? 15) * 1.1) * 100);
  const state = createLiveState(star);
  state.currentBidLakhs = aboveFairLakhs;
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

  state.currentBidLakhs = 1000; // ₹10 Cr for late-clock check
  // Tactical late-clock table holds back early in timer when rng < 0.78
  const panicEarly = decideBotBid({
    team: teams[1],
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
    nowMs: state.deadlineAt - 10000,
    rng: () => 0.2,
  });
  assert.equal(panicEarly.shouldBid, false);

  // Tactical late-clock table fires stepped +₹50L counter inside final 2s
  const panicLate = decideBotBid({
    team: teams[1],
    auctionState: state,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
    nowMs: state.deadlineAt - 1200,
    rng: () => 0.2,
  });
  assert.equal(panicLate.shouldBid, true);
  assert.equal(panicLate.amountLakhs, 1050);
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
  teams[1].ownerName = getFranchiseOwnerName('MI');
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

test('IPL 2018-2026 CSV dataset covers all 300 players, official auction sets, realistic base prices, Fantasy Points, Fan Pulse & portraits', () => {
  assert.equal(SAMPLE_PLAYERS.length, 300);

  const allowedBasePrices = new Set([30, 40, 50, 75, 100, 125, 150, 200]);
  const countsBySet = new Map<string, number>();

  for (const player of SAMPLE_PLAYERS) {
    assert.ok(player.setCode, `Missing setCode for ${player.name}`);
    countsBySet.set(player.setCode, (countsBySet.get(player.setCode) ?? 0) + 1);
    assert.ok(
      allowedBasePrices.has(player.basePriceLakhs),
      `Unexpected base price ${player.basePriceLakhs} for ${player.name}`,
    );
    assert.ok(getPlayerFantasyPoints(player) > 0, `Fantasy points must be > 0 for ${player.name}`);
    const pulse = getPlayerFanPulse(player);
    assert.ok(pulse >= 0 && pulse <= 100, `Fan pulse out of range for ${player.name}: ${pulse}`);

    if (['M1', 'BA1', 'AL1', 'WK1'].includes(player.setCode) || pulse >= 90) {
      const portraitUrl = getPlayerImageUrl(player);
      assert.ok(portraitUrl?.startsWith('/players/'), `Missing local portrait for ${player.name}`);
    }
  }

  for (const code of SET_DISPLAY_ORDER) {
    assert.ok((countsBySet.get(code) ?? 0) > 0, `Expected players in set ${code}`);
  }
});

test('Non-repeating mixed IPL auction sequence combines marquee roles and never repeats blocked hash', () => {
  const firstRun = buildNonRepeatingAuctionSequence(SAMPLE_PLAYERS, []);
  assert.equal(firstRun.players.length, 300);
  assert.equal(firstRun.sequenceHash, computeSequenceHash(firstRun.players));

  // Opening 25 players should contain a realistic mix of batters and bowlers/all-rounders/keepers
  const openingRoles = new Set(firstRun.players.slice(0, 25).map((p) => p.role));
  assert.ok(openingRoles.has('Batter'), 'Expected batters in opening marquee pool');
  assert.ok(openingRoles.has('Bowler'), 'Expected bowlers in opening marquee pool');
  assert.ok(openingRoles.size >= 3, 'Expected at least 3 roles mixed in opening pool');

  const secondRun = buildNonRepeatingAuctionSequence(SAMPLE_PLAYERS, [firstRun.sequenceHash]);
  assert.equal(secondRun.players.length, 300);
  assert.notEqual(secondRun.sequenceHash, firstRun.sequenceHash);
});

test('Display auction sets cover all 10 IPL buckets and drive marquee-first auction sequence', () => {
  const counts = new Map<string, number>();
  for (const player of SAMPLE_PLAYERS) {
    const bucket = getDisplaySetCode(player);
    assert.ok(DISPLAY_SET_ORDER.includes(bucket), `Unexpected display set ${bucket} for ${player.name}`);
    counts.set(bucket, (counts.get(bucket) ?? 0) + 1);
  }
  for (const bucket of DISPLAY_SET_ORDER) {
    assert.ok((counts.get(bucket) ?? 0) > 0, `Expected players in display set ${bucket}`);
  }
  const totalAssigned = Array.from(counts.values()).reduce((sum, n) => sum + n, 0);
  assert.equal(totalAssigned, 300);

  const run = buildNonRepeatingAuctionSequence(SAMPLE_PLAYERS, []);
  const marquee1Count = counts.get('MARQUEE_1') ?? 0;
  assert.ok(
    run.players.slice(0, marquee1Count).every((p) => getDisplaySetCode(p) === 'MARQUEE_1'),
    'Expected auction sequence to begin with Marquee Set 1 players',
  );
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
    ownerName: i === 0 ? 'Tester' : getFranchiseOwnerName(t.code),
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
  assert.ok(report.seasonWinner);
  assert.ok(report.seasonRunnerUp);
  assert.notEqual(report.seasonWinner.teamId, report.seasonRunnerUp.teamId);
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

test('Stepped bid increment helper follows ₹5L / ₹10L / ₹20L / ₹25L / ₹50L slabs', () => {
  assert.equal(getMinBidIncrementLakhs(30, 30), 5);
  assert.equal(getNextSteppedBidLakhs(30, 30, true), 35);
  assert.equal(getNextSteppedBidLakhs(30, 30, false), 30);

  assert.equal(getMinBidIncrementLakhs(120, 100), 10);
  assert.equal(getNextSteppedBidLakhs(120, 100, true), 130);

  assert.equal(getMinBidIncrementLakhs(200, 200), 20);
  assert.equal(getNextSteppedBidLakhs(200, 200, true), 220);

  assert.equal(getMinBidIncrementLakhs(500, 200), 25);
  assert.equal(getNextSteppedBidLakhs(500, 200, true), 525);

  assert.equal(getMinBidIncrementLakhs(1280, 200), 50);
  assert.equal(getNextSteppedBidLakhs(1280, 200, true), 1330);
});

test('computeTeamWeakness tracks all 7 tactical squad buckets and remaining needs', () => {
  const teams = createInitialTeams(12000);
  const keeper = SAMPLE_PLAYERS.find((p) => p.role === 'Wicketkeeper')!;
  const bowler = SAMPLE_PLAYERS.find((p) => p.role === 'Bowler')!;
  const purchases: PurchaseRecord[] = [
    {
      id: 'w1',
      roomId: 'r',
      playerId: keeper.id,
      player: keeper,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 500,
      isBot: false,
      purchasedAt: 1,
    },
    {
      id: 'w2',
      roomId: 'r',
      playerId: bowler.id,
      player: bowler,
      teamId: teams[0].id,
      teamCode: teams[0].code,
      teamName: teams[0].name,
      priceLakhs: 600,
      isBot: false,
      purchasedAt: 2,
    },
  ];
  const report = computeTeamWeakness(teams[0].id, purchases);
  assert.equal(report.buckets.length, 7);
  const keeperBucket = report.buckets.find((b) => b.key === 'keeper');
  assert.equal(keeperBucket?.status, 'filled');
  assert.equal(keeperBucket?.have, 1);
  assert.ok(report.needs.includes('openers'));
});

test('Target bookmarking, hidden owner names, stepped bids, disabled skip/fast-forward, and live lineup ordering in auctionManager', () => {
  const host = { id: 'test_ff_host', username: 'FFHost', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Stepped & Lineup Test Room',
    mode: 'solo',
    privacy: 'private',
    botCount: 9,
  });

  try {
    // No team should expose "Bot" in ownerName
    for (const team of room.teams) {
      assert.equal(/\bbot\b/i.test(team.ownerName), false, `Exposed bot label on ${team.code}: ${team.ownerName}`);
    }

    auctionManager.startAuction(room.code, host.id);
    const activePlayer = room.auctionState.currentPlayer!;
    const updated = auctionManager.updateUserTargets(room.code, host.id, {
      togglePlayerId: activePlayer.id,
      autoBidCapLakhs: 400,
    });
    assert.ok(updated.targetPlayerIdsByUser?.[host.id]?.includes(activePlayer.id));
    assert.equal(updated.autoBidCapLakhsByUser?.[host.id], 400);

    const hostTeam = room.teams.find((t) => t.ownerUserId === host.id)!;

    // Custom off-step human bids are rejected
    assert.throws(
      () =>
        auctionManager.placeBid({
          roomCode: room.code,
          teamId: hostTeam.id,
          amountLakhs: activePlayer.basePriceLakhs + 123,
          actorUserId: host.id,
        }),
      /Next valid bid/i,
    );

    // Valid stepped opening bid succeeds
    const afterBid = auctionManager.placeBid({
      roomCode: room.code,
      teamId: hostTeam.id,
      amountLakhs: activePlayer.basePriceLakhs,
      actorUserId: host.id,
    });
    assert.equal(afterBid.auctionState.currentBidLakhs, activePlayer.basePriceLakhs);

    // Host skip & fast-forward are strictly disabled
    assert.throws(() => auctionManager.skipOrUnsoldCurrent(room.code, host.id, true), /cannot skip/i);
    assert.throws(() => auctionManager.fastForwardCurrent(room.code, host.id), /disabled/i);

    // Live Playing XI & Impact Subs lineup updates persist per team
    const samplePurchase: PurchaseRecord = {
      id: 'lineup_pur_1',
      roomId: room.id,
      playerId: activePlayer.id,
      player: activePlayer,
      teamId: hostTeam.id,
      teamCode: hostTeam.code,
      teamName: hostTeam.name,
      priceLakhs: activePlayer.basePriceLakhs,
      isBot: false,
      purchasedAt: Date.now(),
    };
    room.purchases.push(samplePurchase);
    const afterLineup = auctionManager.updateTeamLineup(room.code, host.id, {
      playingXi: [activePlayer.id],
      impactSubs: [],
    });
    assert.equal(afterLineup.lineupsByTeamId?.[hostTeam.id]?.playingXi[0], activePlayer.id);
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('Game formats match exact Mega, Playing XI, and 16-Player limits and enforce draft eligibility', () => {
  assert.equal(AUCTION_FORMAT_PRESETS.mega.maxSquadSize, 25);
  assert.equal(AUCTION_FORMAT_PRESETS.mega.maxOverseas, 8);
  assert.equal(AUCTION_FORMAT_PRESETS.mega.maxIndian, 17);
  assert.equal(AUCTION_FORMAT_PRESETS.mega.rtmCards, 4);
  assert.equal(AUCTION_FORMAT_PRESETS.mega.allowDraft, false);

  assert.equal(AUCTION_FORMAT_PRESETS.playing_xi.maxSquadSize, 12);
  assert.equal(AUCTION_FORMAT_PRESETS.playing_xi.maxOverseas, 4);
  assert.equal(AUCTION_FORMAT_PRESETS.playing_xi.maxIndian, 8);
  assert.equal(AUCTION_FORMAT_PRESETS.playing_xi.rtmCards, 2);
  assert.equal(AUCTION_FORMAT_PRESETS.playing_xi.allowDraft, true);

  assert.equal(AUCTION_FORMAT_PRESETS.squad_16.maxSquadSize, 16);
  assert.equal(AUCTION_FORMAT_PRESETS.squad_16.maxOverseas, 5);
  assert.equal(AUCTION_FORMAT_PRESETS.squad_16.maxIndian, 11);
  assert.equal(AUCTION_FORMAT_PRESETS.squad_16.rtmCards, 2);
  assert.equal(AUCTION_FORMAT_PRESETS.squad_16.allowDraft, true);

  // Mega forces auction mode even if draft requested
  const megaLimits = getFormatLimits({ auctionFormat: 'mega', playMode: 'draft' });
  assert.equal(megaLimits.playMode, 'auction');
  assert.equal(megaLimits.rtmCards, 4);

  // Draft disables RTMs on Playing XI and 16-Player Squad
  const xiDraft = getFormatLimits({
    auctionFormat: 'playing_xi',
    playMode: 'draft',
    maxSquadSize: 12,
    maxOverseasPlayers: 4,
    maxIndianPlayers: 8,
  });
  assert.equal(xiDraft.playMode, 'draft');
  assert.equal(xiDraft.rtmCards, 0);
});

test('validateDraftPick and validateTradeSwap enforce overseas and Indian caps', () => {
  const teams = createInitialTeams(9000);
  teams[0].ownerType = 'human';
  const osPlayers = SAMPLE_PLAYERS.filter((p) => isPlayerOverseas(p));
  const indPlayers = SAMPLE_PLAYERS.filter((p) => !isPlayerOverseas(p));

  const settings = {
    ...DEFAULT_AUCTION_SETTINGS,
    auctionFormat: 'playing_xi' as const,
    playMode: 'draft' as const,
    maxSquadSize: 12,
    maxOverseasPlayers: 4,
    maxIndianPlayers: 8,
    rtmCardsPerTeam: 0,
  };

  // Fill team 0 with 4 OS players
  const purchases: PurchaseRecord[] = osPlayers.slice(0, 4).map((p, idx) => ({
    id: `dp_${idx}`,
    roomId: 'r_dp',
    playerId: p.id,
    player: p,
    teamId: teams[0].id,
    teamCode: teams[0].code,
    teamName: teams[0].name,
    priceLakhs: 0,
    isBot: false,
    purchasedAt: idx,
  }));

  // 5th OS pick must fail
  const blockedOs = validateDraftPick({
    team: teams[0],
    player: osPlayers[4],
    settings,
    purchases,
  });
  assert.equal(blockedOs.valid, false);
  assert.match(blockedOs.reason ?? '', /Overseas limit/i);

  // Indian pick must succeed
  const okInd = validateDraftPick({
    team: teams[0],
    player: indPlayers[0],
    settings,
    purchases,
  });
  assert.equal(okInd.valid, true);

  // Trade swap giving IND for OS when team 0 already has 4 OS must fail
  purchases.push({
    id: 'dp_ind_0',
    roomId: 'r_dp',
    playerId: indPlayers[0].id,
    player: indPlayers[0],
    teamId: teams[0].id,
    teamCode: teams[0].code,
    teamName: teams[0].name,
    priceLakhs: 0,
    isBot: false,
    purchasedAt: 10,
  });
  purchases.push({
    id: 'dp_os_t1',
    roomId: 'r_dp',
    playerId: osPlayers[5].id,
    player: osPlayers[5],
    teamId: teams[1].id,
    teamCode: teams[1].code,
    teamName: teams[1].name,
    priceLakhs: 0,
    isBot: false,
    purchasedAt: 11,
  });

  const badTrade = validateTradeSwap({
    fromTeamId: teams[0].id,
    toTeamId: teams[1].id,
    offerPlayer: indPlayers[0],
    requestPlayer: osPlayers[5],
    settings,
    purchases,
  });
  assert.equal(badTrade.valid, false);
  assert.match(badTrade.reason ?? '', /overseas cap/i);

  const okTrade = validateTradeSwap({
    fromTeamId: teams[0].id,
    toTeamId: teams[1].id,
    offerPlayer: osPlayers[0],
    requestPlayer: osPlayers[5],
    settings,
    purchases,
  });
  assert.equal(okTrade.valid, true);
});

test('Draft mode flow, post-auction trade window, and disconnect bot takeover work end-to-end', () => {
  const host = { id: 'test_draft_host', username: 'DraftHost', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'Draft & Trade Test Room',
    mode: 'multiplayer',
    privacy: 'private',
    botCount: 9,
    settings: {
      auctionFormat: 'playing_xi',
      playMode: 'draft',
    },
  });

  try {
    assert.equal(room.settings.playMode, 'draft');
    assert.equal(room.settings.rtmCardsPerTeam, 0);
    assert.equal(room.teams[0].rtmRemaining, 0);

    auctionManager.startAuction(room.code, host.id);
    assert.ok(room.draftState);
    assert.equal(room.draftState?.currentTeamId, room.teams[0].id);

    const p0 = room.players[0];
    auctionManager.makeDraftPick({
      roomCode: room.code,
      teamId: room.teams[0].id,
      playerId: p0.id,
      actorUserId: host.id,
    });
    assert.equal(room.draftState?.pickNumber, 1);
    assert.equal(room.draftState?.currentTeamId, room.teams[1].id);
    assert.equal(room.purchases[0].priceLakhs, 0);

    // Simulate disconnect -> bot takeover, then reconnect -> restored
    const fakeWs = { readyState: 1, send: () => {} } as unknown as import('ws').WebSocket;
    const conn = auctionManager.registerClient(fakeWs, host.id);
    auctionManager.joinClientToRoom(conn, room.code);
    assert.equal(room.teams[0].isBotTakeover, false);
    auctionManager.unregisterClient(conn);
    assert.equal(room.teams[0].isBotTakeover, true);
    const conn2 = auctionManager.registerClient(fakeWs, host.id);
    auctionManager.joinClientToRoom(conn2, room.code);
    assert.equal(room.teams[0].isBotTakeover, false);
    auctionManager.unregisterClient(conn2);

    // Give team 1 a player of similar/lower rating and verify trade window swap
    const p1 = room.players.find((p) => p.id !== p0.id && isPlayerOverseas(p) === isPlayerOverseas(p0))!;
    room.purchases.push({
      id: 'pur_t1',
      roomId: room.id,
      playerId: p1.id,
      player: p1,
      teamId: room.teams[1].id,
      teamCode: room.teams[1].code,
      teamName: room.teams[1].name,
      priceLakhs: 0,
      isBot: true,
      purchasedAt: Date.now(),
    });
    // Ensure swap meets bot fair-swap threshold
    const origRating = p0.overallRating;
    p0.overallRating = Math.max(p0.overallRating, p1.overallRating);

    auctionManager.openTradeWindow(room.code, host.id);
    assert.equal(room.auctionState.status, 'trade');

    const afterTrade = auctionManager.proposeTrade(room.code, host.id, {
      toTeamId: room.teams[1].id,
      offerPlayerId: p0.id,
      requestPlayerId: p1.id,
    });
    p0.overallRating = origRating;
    assert.equal(afterTrade.trades?.[0].status, 'accepted');
    assert.equal(afterTrade.purchases.find((p) => p.playerId === p0.id)?.teamId, room.teams[1].id);
    assert.equal(afterTrade.purchases.find((p) => p.playerId === p1.id)?.teamId, room.teams[0].id);

    const finished = auctionManager.closeTradeWindow(room.code, host.id);
    assert.equal(finished.auctionState.status, 'finished');
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

test('Former-team RTM mapping locks stars to their authentic franchise and trade rules enforce max 2 partners & multi-player/cash swaps', () => {
  const kohli = SAMPLE_PLAYERS.find((p) => p.name === 'Virat Kohli')!;
  const rohit = SAMPLE_PLAYERS.find((p) => p.name === 'Rohit Sharma')!;
  const dhoni = SAMPLE_PLAYERS.find((p) => p.name === 'MS Dhoni')!;
  assert.equal(getPlayerFormerTeamCode(kohli), 'RCB');
  assert.equal(getPlayerFormerTeamCode(rohit), 'MI');
  assert.equal(getPlayerFormerTeamCode(dhoni), 'CSK');

  const teams = createInitialTeams(12000);
  const indPlayers = SAMPLE_PLAYERS.filter((p) => !isPlayerOverseas(p));
  const settings = {
    ...DEFAULT_AUCTION_SETTINGS,
    auctionFormat: 'mega' as const,
    playMode: 'auction' as const,
  };
  const purchases: PurchaseRecord[] = [
    { id: 't_1', roomId: 'r', playerId: indPlayers[0].id, player: indPlayers[0], teamId: teams[0].id, teamCode: teams[0].code, teamName: teams[0].name, priceLakhs: 500, isBot: false, purchasedAt: 1 },
    { id: 't_2', roomId: 'r', playerId: indPlayers[1].id, player: indPlayers[1], teamId: teams[0].id, teamCode: teams[0].code, teamName: teams[0].name, priceLakhs: 400, isBot: false, purchasedAt: 2 },
    { id: 't_3', roomId: 'r', playerId: indPlayers[2].id, player: indPlayers[2], teamId: teams[1].id, teamCode: teams[1].code, teamName: teams[1].name, priceLakhs: 600, isBot: true, purchasedAt: 3 },
  ];

  // 2-for-1 with cash allowed when purse covers it
  const valid2for1 = validateTradeSwap({
    fromTeamId: teams[0].id,
    toTeamId: teams[1].id,
    offerPlayers: [indPlayers[0], indPlayers[1]],
    requestPlayers: [indPlayers[2]],
    offerCashLakhs: 300,
    fromTeamPurseLakhs: 500,
    toTeamPurseLakhs: 500,
    settings,
    purchases,
  });
  assert.equal(valid2for1.valid, true);

  // Exceeding leftover purse fails
  const badCash = validateTradeSwap({
    fromTeamId: teams[0].id,
    toTeamId: teams[1].id,
    offerPlayers: [indPlayers[0]],
    requestPlayers: [indPlayers[2]],
    offerCashLakhs: 700,
    fromTeamPurseLakhs: 500,
    toTeamPurseLakhs: 500,
    settings,
    purchases,
  });
  assert.equal(badCash.valid, false);
  assert.match(badCash.reason ?? '', /purse/i);

  // Max 2 distinct trade partner teams enforced
  const priorTrades = [
    {
      id: 'tr1', roomId: 'r', fromTeamId: teams[0].id, toTeamId: teams[2].id,
      offerPlayerId: 'a', requestPlayerId: 'b', offerPlayerIds: ['a'], requestPlayerIds: ['b'],
      status: 'accepted' as const, createdAt: 1,
    },
    {
      id: 'tr2', roomId: 'r', fromTeamId: teams[3].id, toTeamId: teams[0].id,
      offerPlayerId: 'c', requestPlayerId: 'd', offerPlayerIds: ['c'], requestPlayerIds: ['d'],
      status: 'accepted' as const, createdAt: 2,
    },
  ];
  const thirdPartnerBlocked = validateTradeSwap({
    fromTeamId: teams[0].id,
    toTeamId: teams[1].id,
    offerPlayers: [indPlayers[0]],
    requestPlayers: [indPlayers[2]],
    existingTrades: priorTrades,
    settings,
    purchases,
  });
  assert.equal(thirdPartnerBlocked.valid, false);
  assert.match(thirdPartnerBlocked.reason ?? '', /2 different teams/i);
});

test('Model-ready v2 dataset preserves 300 players, numeric Crores guardrails, null empty history, and RTM team', () => {
  assert.equal(SAMPLE_PLAYERS.length, 300);
  let nullHistoryCount = 0;
  for (const p of SAMPLE_PLAYERS) {
    assert.equal(typeof p.basePriceCr, 'number');
    assert.equal(typeof p.fairMarketValueCr, 'number');
    assert.equal(typeof p.minExpectedPriceCr, 'number');
    assert.equal(typeof p.maxAiBidCapCr, 'number');
    assert.ok(p.basePriceCr! > 0);
    assert.ok(p.fairMarketValueCr! >= p.basePriceCr!);
    assert.ok(p.minExpectedPriceCr! >= p.basePriceCr!);
    assert.ok(p.maxAiBidCapCr! >= p.minExpectedPriceCr!);
    assert.ok(p.isIndian === 0 || p.isIndian === 1);
    assert.ok(p.isOverseas === 0 || p.isOverseas === 1);
    assert.equal(p.isIndian! + p.isOverseas!, 1);
    if (p.latestPriceCr === null) nullHistoryCount += 1;
    assert.ok(p.latestPriceCr === null || typeof p.latestPriceCr === 'number');
    assert.ok(p.avgAuctionPriceCrClean === null || typeof p.avgAuctionPriceCrClean === 'number');
  }
  assert.ok(nullHistoryCount > 0, 'Expected blank latest_price_cr rows to stay null, not 0');

  const arshdeep = SAMPLE_PLAYERS.find((p) => p.name === 'Arshdeep Singh')!;
  assert.equal(arshdeep.rtmUsed, 'Yes');
  assert.equal(arshdeep.rtmTeam, 'PBKS');
  assert.equal(arshdeep.rtmThreatFlag, 1);
  assert.equal(getPlayerFormerTeamCode(arshdeep), 'PBKS');
});

test('Bot engine v2 enforces ceiling protection, purse reserve rule, overseas cap, and dropout tags', () => {
  const teams = createInitialTeams(12000);
  const bot = teams[1];
  bot.ownerType = 'bot';
  bot.botProfile = {
    personality: 'taklu_uncle',
    difficulty: 'hard',
    thinkingDelayMs: 900,
  };

  const kohli = SAMPLE_PLAYERS.find((p) => p.name === 'Virat Kohli')!;
  const arshdeep = SAMPLE_PLAYERS.find((p) => p.name === 'Arshdeep Singh')!;
  const osPlayers = SAMPLE_PLAYERS.filter((p) => p.isOverseas === 1);

  // Ceiling protection: valuation never exceeds maxAiBidCapCr (even for Price Inflator on hard difficulty)
  const valLakhs = computeBotMaxValuationLakhs({
    team: bot,
    player: kohli,
    purchases: [],
    settings: DEFAULT_AUCTION_SETTINGS,
    activeBiddersCount: 2,
    currentBidLakhs: 1000,
  });
  assert.ok(valLakhs <= Math.round(kohli.maxAiBidCapCr! * 100));

  // Refuses to bid above maxAiBidCapCr and emits Max Value Reached tag
  const baseState: AuctionState = {
    status: 'live',
    phase: 'bidding',
    currentPlayerIndex: 0,
    currentPlayer: kohli,
    currentBidLakhs: Math.round(kohli.maxAiBidCapCr! * 100),
    highestBidderTeamId: teams[0].id,
    highestBidderTeamCode: teams[0].code,
    highestBidderName: 'Human',
    bidCountOnCurrentPlayer: 10,
    distinctBiddersOnCurrentPlayer: [teams[0].id],
    phaseStartedAt: Date.now() - 1000,
    deadlineAt: Date.now() + 8000,
    remainingMsWhenPaused: null,
    unsoldPlayerIds: [],
    lastEventMessage: null,
    sequenceId: 1,
  };
  const capped = decideBotBid({
    team: bot,
    auctionState: baseState,
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
    rng: () => 0.1,
  });
  assert.equal(capped.shouldBid, false);
  assert.equal(capped.dropoutTag, 'Max Value Reached');

  // Purse reserve rule blocks bid when remaining purse would dip below (slotsLeft - 1) * 0.5 Cr
  const poorBot = { ...bot, purseLakhs: 1200 }; // 12 Cr left, 25 slots -> needs 12 Cr reserve for 24 slots
  const lowPurse = decideBotBid({
    team: poorBot,
    auctionState: {
      ...baseState,
      currentPlayer: arshdeep,
      currentBidLakhs: 200,
    },
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: [],
    rng: () => 0.1,
  });
  assert.equal(lowPurse.shouldBid, false);
  assert.equal(lowPurse.dropoutTag, 'Budget Cap');

  // Overseas cap emits Overseas Cap tag
  const fullOsPurchases: PurchaseRecord[] = osPlayers.slice(0, 8).map((p, idx) => ({
    id: `os_${idx}`,
    roomId: 'r',
    playerId: p.id,
    player: p,
    teamId: bot.id,
    teamCode: bot.code,
    teamName: bot.name,
    priceLakhs: 100,
    isBot: true,
    purchasedAt: idx,
  }));
  const osBlocked = decideBotBid({
    team: bot,
    auctionState: {
      ...baseState,
      currentPlayer: osPlayers[8],
      currentBidLakhs: 100,
    },
    settings: DEFAULT_AUCTION_SETTINGS,
    purchases: fullOsPurchases,
    rng: () => 0.1,
  });
  assert.equal(osBlocked.shouldBid, false);
  assert.equal(osBlocked.dropoutTag, 'Overseas Cap');
});

test('Host purse lock, fresh reshuffle on startAuction, and safe room chat media validation', () => {
  const host = { id: 'test_hall_host', username: 'HallHost', isGuest: true };
  const room = auctionManager.createRoom({
    user: host,
    name: 'AuctionHall Test',
    mode: 'solo',
    privacy: 'private',
    botCount: 9,
  });

  try {
    // 1. Host cannot override startingPurseLakhs away from format preset
    const afterMegaOverride = auctionManager.updateSettings(room.code, host.id, {
      auctionFormat: 'mega',
      startingPurseLakhs: 15000,
    });
    assert.equal(afterMegaOverride.settings.startingPurseLakhs, 12000);

    const afterXiSwitch = auctionManager.updateSettings(room.code, host.id, {
      auctionFormat: 'playing_xi',
      startingPurseLakhs: 6000,
    });
    assert.equal(afterXiSwitch.settings.startingPurseLakhs, 9000);

    const after16Switch = auctionManager.updateSettings(room.code, host.id, {
      auctionFormat: 'squad_16',
      startingPurseLakhs: 15000,
    });
    assert.equal(after16Switch.settings.startingPurseLakhs, 10000);

    // 2. startAuction reshuffles player order away from initial lobby order
    const preStartOrder = room.players.slice(0, 12).map((p) => p.id).join(',');
    const preStartHash = room.sequenceHash;
    auctionManager.startAuction(room.code, host.id);
    const postStartOrder = room.players.slice(0, 12).map((p) => p.id).join(',');
    assert.notEqual(
      room.sequenceHash,
      preStartHash,
      'Expected sequenceHash to rotate on startAuction',
    );
    assert.notEqual(
      postStartOrder,
      preStartOrder,
      'Expected opening draw sequence to reshuffle on startAuction',
    );

    // 3. Chat accepts text, emojis, HTTPS media URLs, and safe base64 GIFs
    auctionManager.addChatMessage(room.code, host, { text: 'Let the bidding war begin! 🔥🔨' });
    auctionManager.addChatMessage(room.code, host, {
      mediaType: 'gif',
      mediaUrl: 'https://media.example.com/gavel.gif',
    });
    const tinyGif = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    const afterChat = auctionManager.addChatMessage(room.code, host, {
      text: 'SOLD!',
      mediaType: 'gif',
      mediaUrl: tinyGif,
    });
    assert.equal(afterChat.chatMessages?.length, 3);
    assert.equal(afterChat.chatMessages?.[2].mediaType, 'gif');

    // Reject empty messages, javascript: URLs, and SVG data URLs
    assert.throws(() => auctionManager.addChatMessage(room.code, host, { text: '   ' }));
    assert.throws(() =>
      auctionManager.addChatMessage(room.code, host, {
        mediaType: 'gif',
        mediaUrl: 'javascript:alert(1)',
      }),
    );
    assert.throws(() =>
      auctionManager.addChatMessage(room.code, host, {
        mediaType: 'image',
        mediaUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      }),
    );
  } finally {
    const rooms = store.getRooms();
    const idx = rooms.findIndex((r) => r.id === room.id);
    if (idx >= 0) rooms.splice(idx, 1);
  }
});

