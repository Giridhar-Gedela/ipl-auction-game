import type {
  AuctionSettings,
  BattingScorecardLine,
  BowlingScorecardLine,
  IplPointsTableRow,
  MatchInningsScorecard,
  MatchPlayerSeasonStats,
  Player,
  PurchaseRecord,
  RoomTeam,
  SeasonFixture,
  SeasonState,
  TeamMatchPlan,
} from '../../shared/types';
import {
  getPlayerFanPulse,
  getPlayerFantasyPoints,
  getTeamRestrictionCounts,
  isPlayerOverseas,
} from './rules';

const VENUES: { venue: string; pitchNote: string; spinBoost: number; paceBoost: number; parRuns: number }[] = [
  { venue: 'Wankhede Stadium, Mumbai', pitchNote: 'True bounce & fast outfield · High-scoring chase friendly', spinBoost: 0.94, paceBoost: 1.05, parRuns: 188 },
  { venue: 'MA Chidambaram Stadium, Chennai', pitchNote: 'Grip & turn for spinners · Middle overs key', spinBoost: 1.14, paceBoost: 0.95, parRuns: 168 },
  { venue: 'M. Chinnaswamy Stadium, Bengaluru', pitchNote: 'Flat batting paradise · Short boundaries', spinBoost: 0.92, paceBoost: 0.94, parRuns: 202 },
  { venue: 'Eden Gardens, Kolkata', pitchNote: 'Crisp carry & dew late · Attack powerplay', spinBoost: 1.0, paceBoost: 1.03, parRuns: 184 },
  { venue: 'Rajiv Gandhi Stadium, Hyderabad', pitchNote: 'Good batting deck early · Slower cutters grip late', spinBoost: 1.02, paceBoost: 1.02, parRuns: 186 },
  { venue: 'Narendra Modi Stadium, Ahmedabad', pitchNote: 'Large square boundaries · Balanced contest', spinBoost: 1.03, paceBoost: 1.04, parRuns: 180 },
  { venue: 'Sawai Mansingh Stadium, Jaipur', pitchNote: 'Spacious outfield · Spinners control middle overs', spinBoost: 1.08, paceBoost: 0.98, parRuns: 174 },
  { venue: 'Ekana Cricket Stadium, Lucknow', pitchNote: 'Two-paced surface · Cutters and spin dominate', spinBoost: 1.12, paceBoost: 0.99, parRuns: 165 },
  { venue: 'Arun Jaitley Stadium, Delhi', pitchNote: 'Lightning outfield · Powerplay runs galore', spinBoost: 0.98, paceBoost: 1.0, parRuns: 192 },
  { venue: 'IS Bindra Stadium, Mohali', pitchNote: 'New ball swing & seam movement early', spinBoost: 0.95, paceBoost: 1.09, parRuns: 178 },
];

export interface MatchPlanAlert {
  severity: 'warn' | 'info' | 'good';
  title: string;
  detail: string;
}

export function generateLeagueFixtures(teams: RoomTeam[]): SeasonFixture[] {
  const active = teams.filter((t) => t.ownerType !== 'empty');
  const pool = active.length >= 2 ? active : teams;
  const n = pool.length;
  const fixtures: SeasonFixture[] = [];

  // Double round-robin pairings capped to 14 matches per team (70 matches for 10 teams)
  const teamIds = pool.map((t) => t.id);
  const rotated = [...teamIds];
  let matchNumber = 1;

  const totalRounds = Math.min(14, n <= 2 ? 2 : (n - 1) * 2);
  for (let round = 0; round < totalRounds; round++) {
    const flip = round >= n - 1;
    for (let i = 0; i < Math.floor(n / 2); i++) {
      const a = rotated[i];
      const b = rotated[n - 1 - i];
      const homeTeamId = flip ? b : a;
      const awayTeamId = flip ? a : b;
      const venueInfo = VENUES[(matchNumber - 1) % VENUES.length];

      fixtures.push({
        id: `m_${matchNumber}`,
        matchNumber,
        stage: 'league',
        label: `Match ${matchNumber}`,
        venue: venueInfo.venue,
        pitchNote: venueInfo.pitchNote,
        homeTeamId,
        awayTeamId,
        played: false,
      });
      matchNumber++;
    }
    // Circle rotation keeping index 0 fixed
    if (n > 2) {
      const last = rotated.pop()!;
      rotated.splice(1, 0, last);
    }
  }

  return fixtures;
}

export function autoBuildTeamMatchPlan(
  teamId: string,
  purchases: PurchaseRecord[],
): TeamMatchPlan {
  const teamPlayers = purchases
    .filter((p) => p.teamId === teamId)
    .map((p) => p.player)
    .sort((a, b) => b.overallRating - a.overallRating);

  if (teamPlayers.length === 0) {
    return {
      xiPlayerIds: [],
      impactSubIds: [],
      battingAggression: { pp: 'balanced', middle: 'balanced', death: 'attack' },
      bowlingOvers: [],
      confirmed: true,
    };
  }

  const chosen: Player[] = [];
  const usedIds = new Set<string>();
  let osCount = 0;
  const maxXiOverseas = 4;

  const tryPick = (p: Player, ignoreOsLimit = false): boolean => {
    if (chosen.length >= 11 || usedIds.has(p.id)) return false;
    const os = isPlayerOverseas(p);
    if (!ignoreOsLimit && os && osCount >= maxXiOverseas) return false;
    chosen.push(p);
    usedIds.add(p.id);
    if (os) osCount += 1;
    return true;
  };

  // 1. Ensure at least 1 Wicketkeeper
  const wk = teamPlayers.find((p) => p.role === 'Wicketkeeper');
  if (wk) tryPick(wk);

  // 2. Ensure at least 4 Bowlers/All-Rounders who can bowl
  const bowlersAndAr = teamPlayers.filter((p) => p.role === 'Bowler' || p.role === 'All-Rounder');
  for (const p of bowlersAndAr) {
    if (chosen.filter((c) => c.role === 'Bowler' || c.role === 'All-Rounder').length >= 5) break;
    tryPick(p);
  }

  // 3. Fill remaining XI slots respecting <= 4 overseas
  for (const p of teamPlayers) {
    if (chosen.length >= 11) break;
    tryPick(p);
  }

  // 4. Fallback if squad is tiny or heavily overseas-skewed
  if (chosen.length < Math.min(11, teamPlayers.length)) {
    for (const p of teamPlayers) {
      if (chosen.length >= 11) break;
      tryPick(p, true);
    }
  }

  // Order XI into realistic batting positions: Openers -> Middle Order -> Finishers -> Bowlers
  const batOrderRank = (p: Player): number => {
    if (p.role === 'Bowler') return 400 - p.battingRating;
    if (p.primaryBatPhase === 'Opener' || p.position === 'Opener') return 100 - p.battingRating;
    if (p.primaryBatPhase === 'Middle Order') return 200 - p.battingRating;
    return 300 - p.battingRating;
  };
  const orderedXi = [...chosen].sort((a, b) => batOrderRank(a) - batOrderRank(b));

  const remainingBench = teamPlayers.filter((p) => !usedIds.has(p.id));
  const impactSubIds = remainingBench.slice(0, 3).map((p) => p.id);

  const bowlingOvers = autoAssignBowlingOvers(orderedXi);

  return {
    xiPlayerIds: orderedXi.map((p) => p.id),
    impactSubIds,
    battingAggression: { pp: 'balanced', middle: 'balanced', death: 'attack' },
    bowlingOvers,
    confirmed: true,
  };
}

export function autoAssignBowlingOvers(xiPlayers: Player[]): string[] {
  if (xiPlayers.length === 0) return [];
  const candidates = [...xiPlayers]
    .sort((a, b) => {
      const aBowl = (a.role === 'Bowler' ? 30 : a.role === 'All-Rounder' ? 18 : 0) + a.bowlingRating;
      const bBowl = (b.role === 'Bowler' ? 30 : b.role === 'All-Rounder' ? 18 : 0) + b.bowlingRating;
      return bBowl - aBowl;
    })
    .slice(0, Math.min(6, xiPlayers.length));

  const overs = new Array<string>(20).fill(candidates[0].id);
  const usedCount = new Map<string, number>();

  const ppOrder = [...candidates].sort((a, b) => {
    const as = (a.primaryBowlPhase === 'Powerplay' ? 25 : 0) + a.bowlingRating;
    const bs = (b.primaryBowlPhase === 'Powerplay' ? 25 : 0) + b.bowlingRating;
    return bs - as;
  });
  const deathOrder = [...candidates].sort((a, b) => {
    const as = (a.primaryBowlPhase === 'Death' ? 28 : 0) + a.bowlingRating;
    const bs = (b.primaryBowlPhase === 'Death' ? 28 : 0) + b.bowlingRating;
    return bs - as;
  });
  const midOrder = [...candidates].sort((a, b) => {
    const as = (a.primaryBowlPhase === 'Middle' || a.bowlingDiscipline === 'Spin' ? 25 : 0) + a.bowlingRating;
    const bs = (b.primaryBowlPhase === 'Middle' || b.bowlingDiscipline === 'Spin' ? 25 : 0) + b.bowlingRating;
    return bs - as;
  });

  const pickBowlerForOver = (pool: Player[], prevBowlerId: string | null): string => {
    for (const p of pool) {
      if (p.id === prevBowlerId) continue;
      if ((usedCount.get(p.id) ?? 0) < 4) {
        usedCount.set(p.id, (usedCount.get(p.id) ?? 0) + 1);
        return p.id;
      }
    }
    for (const p of candidates) {
      if ((usedCount.get(p.id) ?? 0) < 4) {
        usedCount.set(p.id, (usedCount.get(p.id) ?? 0) + 1);
        return p.id;
      }
    }
    return candidates[0].id;
  };

  let prevId: string | null = null;
  for (let over = 1; over <= 20; over++) {
    const list = over <= 6 ? ppOrder : over >= 16 ? deathOrder : midOrder;
    const chosenId = pickBowlerForOver(list, prevId);
    overs[over - 1] = chosenId;
    prevId = chosenId;
  }

  return overs;
}

export function analyzeMatchPlanAlerts(params: {
  plan: TeamMatchPlan;
  playerMap: Map<string, Player>;
  opponentPlan?: TeamMatchPlan;
}): { alerts: MatchPlanAlert[]; positionPenalties: Record<string, number> } {
  const { plan, playerMap, opponentPlan } = params;
  const alerts: MatchPlanAlert[] = [];
  const positionPenalties: Record<string, number> = {};

  const xi = plan.xiPlayerIds.map((id) => playerMap.get(id)).filter((p): p is Player => Boolean(p));
  const osCount = xi.filter(isPlayerOverseas).length;
  if (osCount > 4) {
    alerts.push({
      severity: 'warn',
      title: `Overseas limit (${osCount}/4)`,
      detail: 'IPL Playing XI allows maximum 4 overseas players.',
    });
  }

  const hasKeeper = xi.some((p) => p.role === 'Wicketkeeper');
  if (xi.length > 0 && !hasKeeper) {
    alerts.push({
      severity: 'warn',
      title: 'No specialist Wicketkeeper',
      detail: 'Add a Wicketkeeper to avoid fielding/keeping penalties.',
    });
  }

  xi.forEach((p, idx) => {
    const pos = idx + 1;
    if (p.role === 'Bowler' && pos <= 6) {
      positionPenalties[p.id] = -4;
      alerts.push({
        severity: 'warn',
        title: `${p.name} out of position (#${pos}) (-4)`,
        detail: 'Pure bowler slotted in top 6 takes batting penalty.',
      });
    } else if (p.primaryBatPhase === 'Opener' && pos >= 6) {
      positionPenalties[p.id] = -2;
      alerts.push({
        severity: 'info',
        title: `${p.name} slotted low (#${pos}) (-2)`,
        detail: 'Opener performs strongest in spots 1–3.',
      });
    } else if (p.primaryBatPhase === 'Finisher' && pos <= 2) {
      positionPenalties[p.id] = -2;
      alerts.push({
        severity: 'info',
        title: `${p.name} opening (#${pos}) (-2)`,
        detail: 'Finisher maximizes impact at #5–#7.',
      });
    }
  });

  if (opponentPlan) {
    const oppXi = opponentPlan.xiPlayerIds
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p));
    const spinWeakBatters = oppXi.filter((p) => p.vsSpinTag === 'Weak vs Spin').length;
    const paceWeakBatters = oppXi.filter((p) => p.vsPaceTag === 'Weak vs Pace').length;
    if (spinWeakBatters >= 2) {
      alerts.push({
        severity: 'good',
        title: `Spin Target (${spinWeakBatters} weak vs Spin)`,
        detail: 'Prioritize spinners through Overs 7–15 to exploit opponent weakness.',
      });
    } else if (paceWeakBatters >= 2) {
      alerts.push({
        severity: 'good',
        title: `Pace Target (${paceWeakBatters} weak vs Pace)`,
        detail: 'Attack with express pacers in Powerplay and Death.',
      });
    }
  }

  return { alerts, positionPenalties };
}

function deterministicHash(seed: string): () => number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function formatOversFromBalls(balls: number): string {
  const full = Math.floor(balls / 6);
  const rem = balls % 6;
  return rem === 0 ? `${full}.0` : `${full}.${rem}`;
}

function simulateInnings(params: {
  battingTeam: RoomTeam;
  bowlingTeam: RoomTeam;
  battingPlan: TeamMatchPlan;
  bowlingPlan: TeamMatchPlan;
  playerMap: Map<string, Player>;
  targetRuns: number | null;
  venueSpec: { spinBoost: number; paceBoost: number; parRuns: number };
  rng: () => number;
}): MatchInningsScorecard {
  const { battingTeam, bowlingTeam, battingPlan, bowlingPlan, playerMap, targetRuns, venueSpec, rng } = params;

  const { positionPenalties } = analyzeMatchPlanAlerts({
    plan: battingPlan,
    playerMap,
  });

  const batters = battingPlan.xiPlayerIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));

  const fallbackBowlers = bowlingPlan.xiPlayerIds
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p))
    .slice(-5);

  const bowlerScheduleIds =
    bowlingPlan.bowlingOvers.length === 20
      ? bowlingPlan.bowlingOvers
      : autoAssignBowlingOvers(
          bowlingPlan.xiPlayerIds
            .map((id) => playerMap.get(id))
            .filter((p): p is Player => Boolean(p)),
        );

  const batLines: BattingScorecardLine[] = batters.map((p) => ({
    playerId: p.id,
    playerName: p.name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    dismissal: 'not out',
  }));

  const bowlMap = new Map<string, BowlingScorecardLine>();
  const ensureBowlerLine = (p: Player): BowlingScorecardLine => {
    let line = bowlMap.get(p.id);
    if (!line) {
      line = {
        playerId: p.id,
        playerName: p.name,
        overs: '0.0',
        runs: 0,
        wickets: 0,
        economy: 0,
        dots: 0,
      };
      bowlMap.set(p.id, line);
    }
    return line;
  };
  const bowlerBallsMap = new Map<string, number>();

  if (batLines.length < 2) {
    return {
      battingTeamId: battingTeam.id,
      battingTeamCode: battingTeam.code,
      bowlingTeamId: bowlingTeam.id,
      bowlingTeamCode: bowlingTeam.code,
      runs: 110,
      wickets: 10,
      overs: '16.4',
      ballsBowled: 100,
      batters: batLines,
      bowlers: Array.from(bowlMap.values()),
    };
  }

  let strikerIdx = 0;
  let nonStrikerIdx = 1;
  let nextBatterIdx = 2;
  let totalRuns = 0;
  let totalWickets = 0;
  let ballsBowled = 0;
  const maxWickets = Math.min(10, batLines.length - 1);

  for (let over = 1; over <= 20; over++) {
    if (totalWickets >= maxWickets) break;
    if (targetRuns !== null && totalRuns >= targetRuns) break;

    const phase = over <= 6 ? 'pp' : over >= 16 ? 'death' : 'middle';
    const aggr = battingPlan.battingAggression[phase];
    const aggrMult = aggr === 'attack' ? 1.13 : aggr === 'steady' ? 0.9 : 1.0;
    const wicketRiskMult = aggr === 'attack' ? 1.16 : aggr === 'steady' ? 0.84 : 1.0;

    const bowlerId = bowlerScheduleIds[over - 1] ?? fallbackBowlers[0]?.id;
    const bowler = (bowlerId ? playerMap.get(bowlerId) : null) ?? fallbackBowlers[0] ?? batters[0];
    const bLine = ensureBowlerLine(bowler);
    const isSpin = bowler.bowlingDiscipline === 'Spin';
    const phaseBowlingBonus =
      (phase === 'pp' && bowler.primaryBowlPhase === 'Powerplay') ||
      (phase === 'middle' && bowler.primaryBowlPhase === 'Middle') ||
      (phase === 'death' && bowler.primaryBowlPhase === 'Death')
        ? 4
        : 0;

    for (let ball = 1; ball <= 6; ball++) {
      if (totalWickets >= maxWickets) break;
      if (targetRuns !== null && totalRuns >= targetRuns) break;

      const strikerPlayer = batters[strikerIdx];
      const sLine = batLines[strikerIdx];
      ballsBowled += 1;
      sLine.balls += 1;
      const bBalls = (bowlerBallsMap.get(bowler.id) ?? 0) + 1;
      bowlerBallsMap.set(bowler.id, bBalls);

      const penalty = positionPenalties[strikerPlayer.id] ?? 0;
      const effBat = Math.max(40, strikerPlayer.battingRating + penalty);
      const effBowl = bowler.bowlingRating + phaseBowlingBonus;

      // Matchup split edge
      let matchupDelta = 0;
      if (isSpin) {
        if (strikerPlayer.vsSpinTag === 'Strong vs Spin') matchupDelta += 5;
        else if (strikerPlayer.vsSpinTag === 'Weak vs Spin') matchupDelta -= 6;
      } else {
        if (strikerPlayer.vsPaceTag === 'Strong vs Pace') matchupDelta += 5;
        else if (strikerPlayer.vsPaceTag === 'Weak vs Pace') matchupDelta -= 6;
      }

      const ratingEdge = (effBat - effBowl + matchupDelta) / 140;
      const pitchBowlFactor = isSpin ? venueSpec.spinBoost : venueSpec.paceBoost;
      const parFactor = venueSpec.parRuns / 182;

      const wktProb = Math.min(
        0.13,
        Math.max(0.025, (0.047 - ratingEdge * 0.024) * wicketRiskMult * pitchBowlFactor),
      );

      const roll = rng();
      if (roll < wktProb) {
        totalWickets += 1;
        bLine.wickets += 1;
        bLine.dots += 1;
        sLine.dismissal = `b ${bowler.name}`;
        if (nextBatterIdx < batLines.length) {
          strikerIdx = nextBatterIdx;
          nextBatterIdx += 1;
        } else {
          break;
        }
        continue;
      }

      const rScale = parFactor * aggrMult * (1 + ratingEdge * 0.35) / pitchBowlFactor;
      const sixProb = Math.min(0.18, Math.max(0.02, (phase === 'death' ? 0.11 : 0.065) * rScale));
      const fourProb = Math.min(0.24, Math.max(0.05, (phase === 'pp' ? 0.16 : 0.12) * rScale));
      const dotProb = Math.min(0.45, Math.max(0.18, 0.34 / Math.max(0.7, rScale)));

      const r2 = rng();
      let runs = 1;
      if (r2 < dotProb) {
        runs = 0;
        bLine.dots += 1;
      } else if (r2 < dotProb + sixProb) {
        runs = 6;
        sLine.sixes += 1;
      } else if (r2 < dotProb + sixProb + fourProb) {
        runs = 4;
        sLine.fours += 1;
      } else if (r2 > 0.88) {
        runs = 2;
      }

      sLine.runs += runs;
      bLine.runs += runs;
      totalRuns += runs;

      if (runs % 2 === 1) {
        const tmp = strikerIdx;
        strikerIdx = nonStrikerIdx;
        nonStrikerIdx = tmp;
      }
    }

    // End of over strike swap
    const tmp = strikerIdx;
    strikerIdx = nonStrikerIdx;
    nonStrikerIdx = tmp;
  }

  for (const b of batLines) {
    b.strikeRate = b.balls > 0 ? Number(((b.runs / b.balls) * 100).toFixed(1)) : 0;
  }
  const bowlersList: BowlingScorecardLine[] = [];
  for (const [id, line] of bowlMap.entries()) {
    const balls = bowlerBallsMap.get(id) ?? 0;
    line.overs = formatOversFromBalls(balls);
    line.economy = balls > 0 ? Number(((line.runs / balls) * 6).toFixed(2)) : 0;
    bowlersList.push(line);
  }

  return {
    battingTeamId: battingTeam.id,
    battingTeamCode: battingTeam.code,
    bowlingTeamId: bowlingTeam.id,
    bowlingTeamCode: bowlingTeam.code,
    runs: totalRuns,
    wickets: totalWickets,
    overs: formatOversFromBalls(ballsBowled),
    ballsBowled,
    batters: batLines.filter((b) => b.balls > 0 || b.dismissal !== 'not out'),
    bowlers: bowlersList,
  };
}

export function simulateT20Match(params: {
  fixture: SeasonFixture;
  homeTeam: RoomTeam;
  awayTeam: RoomTeam;
  homePlan: TeamMatchPlan;
  awayPlan: TeamMatchPlan;
  playerMap: Map<string, Player>;
  seedSuffix?: string;
}): SeasonFixture {
  const { fixture, homeTeam, awayTeam, homePlan, awayPlan, playerMap, seedSuffix } = params;
  const venueSpec = VENUES[(fixture.matchNumber - 1) % VENUES.length];
  const rng = deterministicHash(`${fixture.id}-${homeTeam.id}-${awayTeam.id}-${seedSuffix ?? ''}`);

  const batFirstHome = rng() < 0.5;
  const firstTeam = batFirstHome ? homeTeam : awayTeam;
  const secondTeam = batFirstHome ? awayTeam : homeTeam;
  const firstPlan = batFirstHome ? homePlan : awayPlan;
  const secondPlan = batFirstHome ? awayPlan : homePlan;

  const innings1 = simulateInnings({
    battingTeam: firstTeam,
    bowlingTeam: secondTeam,
    battingPlan: firstPlan,
    bowlingPlan: secondPlan,
    playerMap,
    targetRuns: null,
    venueSpec,
    rng,
  });

  const innings2 = simulateInnings({
    battingTeam: secondTeam,
    bowlingTeam: firstTeam,
    battingPlan: secondPlan,
    bowlingPlan: firstPlan,
    playerMap,
    targetRuns: innings1.runs + 1,
    venueSpec,
    rng,
  });

  let winnerTeamId = firstTeam.id;
  let summary = '';
  if (innings2.runs > innings1.runs) {
    winnerTeamId = secondTeam.id;
    const wktsLeft = Math.max(1, 10 - innings2.wickets);
    summary = `${secondTeam.code} won by ${wktsLeft} wkt${wktsLeft === 1 ? '' : 's'} (${innings2.runs}/${innings2.wickets} vs ${innings1.runs}/${innings1.wickets})`;
  } else if (innings1.runs > innings2.runs) {
    winnerTeamId = firstTeam.id;
    const margin = innings1.runs - innings2.runs;
    summary = `${firstTeam.code} won by ${margin} run${margin === 1 ? '' : 's'} (${innings1.runs}/${innings1.wickets} vs ${innings2.runs}/${innings2.wickets})`;
  } else {
    // Super Over tiebreaker edge to higher batting team
    winnerTeamId = secondTeam.id;
    summary = `${secondTeam.code} won Super Over after ${innings1.runs} tie`;
  }

  // Player of the Match heuristic
  let bestScore = -1;
  let potmId = '';
  let potmName = '';
  for (const inn of [innings1, innings2]) {
    const wonTeamBonus = inn.battingTeamId === winnerTeamId ? 15 : 0;
    for (const b of inn.batters) {
      const impact = b.runs + (b.strikeRate >= 150 ? 12 : 0) + wonTeamBonus;
      if (impact > bestScore) {
        bestScore = impact;
        potmId = b.playerId;
        potmName = `${b.playerName} (${b.runs} off ${b.balls})`;
      }
    }
    const bowlBonus = inn.bowlingTeamId === winnerTeamId ? 15 : 0;
    for (const bw of inn.bowlers) {
      const impact = bw.wickets * 24 + (bw.economy <= 7 ? 12 : 0) + bowlBonus;
      if (impact > bestScore) {
        bestScore = impact;
        potmId = bw.playerId;
        potmName = `${bw.playerName} (${bw.wickets}/${bw.runs})`;
      }
    }
  }

  return {
    ...fixture,
    played: true,
    winnerTeamId,
    summary,
    innings1,
    innings2,
    playerOfTheMatchId: potmId,
    playerOfTheMatchName: potmName,
  };
}

export function accumulateMatchStats(
  statsMap: Record<string, MatchPlayerSeasonStats>,
  fixture: SeasonFixture,
): Record<string, MatchPlayerSeasonStats> {
  const next = { ...statsMap };
  const touch = (id: string, name: string, teamId: string, teamCode: string) => {
    if (!next[id]) {
      next[id] = {
        playerId: id,
        playerName: name,
        teamId,
        teamCode,
        runs: 0,
        ballsFaced: 0,
        wickets: 0,
        runsConceded: 0,
        ballsBowled: 0,
        matches: 0,
      };
    }
    return next[id];
  };

  for (const inn of [fixture.innings1, fixture.innings2]) {
    if (!inn) continue;
    for (const b of inn.batters) {
      const s = touch(b.playerId, b.playerName, inn.battingTeamId, inn.battingTeamCode);
      next[b.playerId] = {
        ...s,
        runs: s.runs + b.runs,
        ballsFaced: s.ballsFaced + b.balls,
        matches: s.matches + 1,
      };
    }
    for (const bw of inn.bowlers) {
      const s = touch(bw.playerId, bw.playerName, inn.bowlingTeamId, inn.bowlingTeamCode);
      const [ovStr, remStr] = bw.overs.split('.');
      const balls = Number(ovStr || 0) * 6 + Number(remStr || 0);
      next[bw.playerId] = {
        ...s,
        wickets: s.wickets + bw.wickets,
        runsConceded: s.runsConceded + bw.runs,
        ballsBowled: s.ballsBowled + balls,
      };
    }
  }
  return next;
}

export function computeLiveSeasonPointsTable(
  teams: RoomTeam[],
  fixtures: SeasonFixture[],
  purchases: PurchaseRecord[],
): IplPointsTableRow[] {
  const byId = new Map<
    string,
    {
      played: number;
      won: number;
      lost: number;
      runsFor: number;
      ballsFor: number;
      runsAgainst: number;
      ballsAgainst: number;
      form: ('W' | 'L')[];
    }
  >();

  for (const t of teams) {
    byId.set(t.id, {
      played: 0,
      won: 0,
      lost: 0,
      runsFor: 0,
      ballsFor: 0,
      runsAgainst: 0,
      ballsAgainst: 0,
      form: [],
    });
  }

  for (const f of fixtures) {
    if (!f.played || f.stage !== 'league' || !f.innings1 || !f.innings2) continue;
    const t1 = byId.get(f.innings1.battingTeamId);
    const t2 = byId.get(f.innings2.battingTeamId);
    if (!t1 || !t2) continue;

    // IPL NRR counts all-out innings as full 120 balls
    const b1Eff = f.innings1.wickets >= 10 ? 120 : Math.max(1, f.innings1.ballsBowled);
    const b2Eff = f.innings2.wickets >= 10 ? 120 : Math.max(1, f.innings2.ballsBowled);

    t1.played += 1;
    t2.played += 1;
    t1.runsFor += f.innings1.runs;
    t1.ballsFor += b1Eff;
    t1.runsAgainst += f.innings2.runs;
    t1.ballsAgainst += b2Eff;

    t2.runsFor += f.innings2.runs;
    t2.ballsFor += b2Eff;
    t2.runsAgainst += f.innings1.runs;
    t2.ballsAgainst += b1Eff;

    if (f.winnerTeamId === f.innings1.battingTeamId) {
      t1.won += 1;
      t2.lost += 1;
      t1.form.push('W');
      t2.form.push('L');
    } else {
      t2.won += 1;
      t1.lost += 1;
      t2.form.push('W');
      t1.form.push('L');
    }
  }

  const rows: IplPointsTableRow[] = teams.map((t) => {
    const rec = byId.get(t.id)!;
    const counts = getTeamRestrictionCounts(t.id, purchases);
    const teamPurchases = purchases.filter((p) => p.teamId === t.id);
    const fantasyScore = teamPurchases.reduce((s, p) => s + getPlayerFantasyPoints(p.player), 0);
    const fanPulse = Number(
      teamPurchases.reduce((s, p) => s + getPlayerFanPulse(p.player), 0).toFixed(1),
    );

    const rrFor = rec.ballsFor > 0 ? (rec.runsFor / rec.ballsFor) * 6 : 0;
    const rrAgainst = rec.ballsAgainst > 0 ? (rec.runsAgainst / rec.ballsAgainst) * 6 : 0;
    const nrr = Number((rrFor - rrAgainst).toFixed(3));

    return {
      position: 0,
      teamId: t.id,
      teamCode: t.code,
      teamName: t.name,
      primaryColor: t.primaryColor,
      played: rec.played,
      won: rec.won,
      lost: rec.lost,
      points: rec.won * 2,
      netRunRate: nrr,
      fantasyScore: counts.squadCount > 0 ? fantasyScore : 0,
      fanPulse: counts.squadCount > 0 ? fanPulse : 0,
      recentForm: rec.form.slice(-5),
    };
  });

  rows.sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.netRunRate !== a.netRunRate) return b.netRunRate - a.netRunRate;
    return b.fantasyScore - a.fantasyScore;
  });

  return rows.map((r, i) => ({ ...r, position: i + 1 }));
}

export function initializeSeasonState(
  teams: RoomTeam[],
  purchases: PurchaseRecord[],
  _settings: AuctionSettings,
  seasonNumber = 1,
): SeasonState {
  const fixtures = generateLeagueFixtures(teams);
  const plansByTeam: Record<string, TeamMatchPlan> = {};
  for (const t of teams) {
    plansByTeam[t.id] = autoBuildTeamMatchPlan(t.id, purchases);
  }
  return {
    seasonNumber,
    fixtures,
    currentFixtureIndex: 0,
    plansByTeam,
    playerStats: {},
    autoSimulateRest: false,
    championTeamId: null,
    playoffsGenerated: false,
  };
}
