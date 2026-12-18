import fs from 'node:fs';
import path from 'node:path';

const CSV_PATH = path.resolve(
  process.cwd(),
  'public/assets/aistudio/ipl_players_2018_2026-v5_04b55e42.csv',
);
const OUT_JSON = path.resolve(process.cwd(), 'src/data/players.json');

const SPINNERS = new Set([
  'Kuldeep Yadav',
  'Yuzvendra Chahal',
  'Ravi Bishnoi',
  'Varun Chakravarthy',
  'Rahul Chahar',
  'Adam Zampa',
  'Tabraiz Shamsi',
  'Rashid Khan',
  'Noor Ahmad',
  'Maheesh Theekshana',
  'Harbhajan Singh',
  'Amit Mishra',
  'Piyush Chawla',
  'Pragyan Ojha',
  'Imran Tahir',
  'Samuel Badree',
  'Mujeeb Ur Rahman',
  'Sandeep Lamichhane',
  'Sai Kishore',
  'Murugan Ashwin',
  'Shreyas Gopal',
  'Suyash Sharma',
  'Adil Rashid',
  'Keshav Maharaj',
  'Akeal Hosein',
  'Allah Ghazanfar',
]);

const SPIN_ALLROUNDERS = new Set([
  'Ravindra Jadeja',
  'Axar Patel',
  'Ravichandran Ashwin',
  'Krunal Pandya',
  'Washington Sundar',
  'Riyan Parag',
  'Sunil Narine',
  'Glenn Maxwell',
  'Moeen Ali',
  'Liam Livingstone',
  'Mitchell Santner',
  'Wanindu Hasaranga',
  'Shakib Al Hasan',
  'Abhishek Sharma',
  'Rachin Ravindra',
  'Will Jacks',
  'Roston Chase',
  'Mohammad Nabi',
  'Ashton Agar',
  'Tanush Kotian',
  'Shams Mulani',
  'Pawan Negi',
  'Krishnappa Gowtham',
  'Harpreet Brar',
  'Rahul Tewatia',
  'Nishant Sindhu',
  'Lalit Yadav',
  'Swapnil Singh',
]);

const ICONIC_HYPE_BOOST = {
  'Virat Kohli': 11,
  'MS Dhoni': 11,
  'Rohit Sharma': 10,
  'Jasprit Bumrah': 10,
  'AB de Villiers': 10,
  'Suryakumar Yadav': 9,
  'Hardik Pandya': 9,
  'Rashid Khan': 9,
  'Chris Gayle': 9,
  'Andre Russell': 9,
  'Sunil Narine': 9,
  'Rishabh Pant': 8,
  'Sanju Samson': 8,
  'Ravindra Jadeja': 8,
  'KL Rahul': 8,
  'Shubman Gill': 8,
  'Yashasvi Jaiswal': 8,
  'Jos Buttler': 8,
  'Glenn Maxwell': 8,
  'Pat Cummins': 8,
  'Rinku Singh': 7,
  'Abhishek Sharma': 7,
  'Bhuvneshwar Kumar': 7,
  'Yuzvendra Chahal': 7,
  'Lasith Malinga': 7,
  'Kieron Pollard': 7,
  'Dwayne Bravo': 7,
  'David Warner': 7,
  'Trent Boult': 7,
  'Mitchell Starc': 7,
  'Heinrich Klaasen': 7,
  'Nicholas Pooran': 7,
};

function toSlug(name) {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeRole(rawRole) {
  const clean = rawRole.trim().toLowerCase();
  if (clean === 'all-rounder' || clean === 'all rounder') return 'All-Rounder';
  if (clean === 'wicket-keeper' || clean === 'wicketkeeper') return 'Wicketkeeper';
  if (clean === 'bowler') return 'Bowler';
  return 'Batter';
}

function parseBaseHintLakhs(raw) {
  const v = raw.trim().toLowerCase();
  if (v.includes('cr')) {
    const num = parseFloat(v);
    return Number.isFinite(num) ? Math.round(num * 100) : 100;
  }
  const num = parseFloat(v);
  return Number.isFinite(num) ? Math.round(num) : 50;
}

function computeRatings({ name, role, matches, runs, battingAvg, strikeRate, wickets, economy, rating }) {
  const batSkill =
    runs >= 200
      ? Math.min(
          98,
          Math.max(
            42,
            Math.round(
              rating * 0.62 +
                Math.min(22, Math.sqrt(runs) * 0.19) +
                Math.max(0, battingAvg - 18) * 0.42 +
                Math.max(0, strikeRate - 115) * 0.25,
            ),
          ),
        )
      : Math.min(58, Math.max(18, Math.round(18 + battingAvg * 1.4 + (strikeRate - 70) * 0.18)));

  const bowlSkill =
    wickets >= 20
      ? Math.min(
          98,
          Math.max(
            45,
            Math.round(
              rating * 0.62 +
                Math.min(24, Math.sqrt(wickets) * 0.95) +
                (economy > 0 ? Math.max(0, (8.8 - economy) * 6.2) : 0),
            ),
          ),
        )
      : Math.min(48, Math.max(14, Math.round(14 + wickets * 0.9)));

  const overallRating = Math.min(99, Math.max(60, Math.round(rating)));

  // Balanced Career + Peak Impact Fantasy Points (~240 to ~2200 scale)
  const capMatches = Math.min(matches, 360);
  const capRuns = Math.min(runs, 10500);
  const capWkts = Math.min(wickets, 340);

  const batPts =
    capRuns * 0.085 +
    (runs >= 250
      ? Math.max(0, battingAvg - 19) * 11.5 + Math.max(0, strikeRate - 118) * 7.2
      : 0);
  const bowlPts =
    capWkts * 3.1 +
    (wickets >= 35 && economy > 0 ? Math.max(0, (8.4 - economy) * 145) : 0);
  const wkBonus = role === 'Wicketkeeper' ? capMatches * 1.25 : 0;
  const ratingBonus = Math.max(0, rating - 55) * 13.5;

  // Moderate all-rounder double-counting so top batters/pacers/WKs stay on par in M1
  const fantasyRaw =
    role === 'All-Rounder'
      ? batPts * 0.66 + bowlPts * 0.68 + capMatches * 0.8 + ratingBonus
      : batPts + bowlPts + wkBonus + capMatches * 0.9 + ratingBonus;

  const fantasyPoints = Math.round(fantasyRaw);

  const boost = ICONIC_HYPE_BOOST[name] ?? 0;
  const flairBonus =
    (strikeRate >= 146 && runs >= 1200 ? 4 : 0) +
    (wickets >= 180 && economy <= 7.6 ? 4 : 0) +
    (runs >= 5500 ? 3 : 0) +
    (rating >= 92 ? 3 : 0);
  const fanPulse = Math.min(
    100,
    Math.max(32, Math.round(rating * 0.84 + boost + flairBonus)),
  );

  let fanPulseLabel = 'Dark Horse';
  if (fanPulse >= 93) fanPulseLabel = 'Fan Favorite';
  else if (fanPulse >= 86) fanPulseLabel = 'Clutch Icon';
  else if (fanPulse >= 78) fanPulseLabel = 'Crowd Puller';
  else if (fanPulse >= 68) fanPulseLabel = 'Cult Hero';
  else if (fanPulse >= 56) fanPulseLabel = 'Rising Spark';

  return {
    battingRating: role === 'Bowler' ? Math.min(batSkill, 65) : batSkill,
    bowlingRating:
      role === 'Wicketkeeper' ? 16 : role === 'Batter' ? Math.min(bowlSkill, 52) : bowlSkill,
    overallRating,
    fantasyPoints,
    fanPulse,
    fanPulseLabel,
  };
}

function deriveBasePriceLakhs(setCode, player) {
  const { fantasyPoints, overallRating, csvBaseHint } = player;
  if (setCode === 'M1') return 200;

  if (['BA1', 'AL1', 'WK1', 'FA1', 'SP1'].includes(setCode)) {
    if (fantasyPoints >= 1420 || (overallRating >= 91 && csvBaseHint >= 200)) return 200;
    if (fantasyPoints >= 1140 || overallRating >= 85 || csvBaseHint >= 150) return 150;
    if (fantasyPoints >= 880 || overallRating >= 79 || csvBaseHint >= 100) return 100;
    return 75;
  }

  // Remaining / Emerging sets (Set 7+)
  if (fantasyPoints >= 980 || (overallRating >= 82 && csvBaseHint >= 125)) return 100;
  if (fantasyPoints >= 760 || overallRating >= 78 || csvBaseHint === 75) return 75;
  if (fantasyPoints >= 560 || overallRating >= 70 || csvBaseHint >= 40) return 50;
  return 30;
}

const rawLines = fs.readFileSync(CSV_PATH, 'utf8').trim().split(/\r?\n/);
const parsedPlayers = [];

for (let i = 1; i < rawLines.length; i++) {
  const cols = rawLines[i].split(',').map((s) => s.trim());
  const name = cols[0];
  if (!name) continue;
  const country = cols[1] || 'India';
  const role = normalizeRole(cols[2] || 'Batter');
  const batRaw = cols[3] || 'Right-hand';
  const bowlRaw = cols[4] || '';
  const battingStyle = batRaw.includes('Bat') ? batRaw : `${batRaw} Bat`;
  const csvBaseHint = parseBaseHintLakhs(cols[5] || '50 Lakh');
  const position = cols[6] || 'Middle-order';
  const matches = Number(cols[7]) || 0;
  const runs = Number(cols[8]) || 0;
  const battingAvg = Number(cols[9]) || 0;
  const strikeRate = Number(cols[10]) || 0;
  const wickets = Number(cols[11]) || 0;
  const economy = Number(cols[12]) || 0;
  const rating = Number(cols[13]) || 72;

  let bowlingDiscipline = 'None';
  if (role === 'Bowler') {
    bowlingDiscipline = SPINNERS.has(name) ? 'Spin' : 'Pace';
  } else if (role === 'All-Rounder') {
    bowlingDiscipline = SPIN_ALLROUNDERS.has(name) ? 'Spin' : 'Pace';
  }

  let bowlingStyle = 'Wicketkeeper';
  if (role === 'Bowler' || role === 'All-Rounder') {
    const arm = bowlRaw || (batRaw.startsWith('Left') ? 'Left-arm' : 'Right-arm');
    bowlingStyle = `${arm} ${bowlingDiscipline}`;
  } else if (bowlRaw) {
    bowlingStyle = `${bowlRaw} Part-time`;
  }

  // Deterministic age estimate based on matches experience (20..39)
  const age = Math.min(39, Math.max(19, Math.round(20 + Math.min(18, matches / 25))));

  const metrics = computeRatings({
    name,
    role,
    matches,
    runs,
    battingAvg,
    strikeRate,
    wickets,
    economy,
    rating,
  });

  parsedPlayers.push({
    id: `ipl_${String(i).padStart(3, '0')}_${toSlug(name).slice(0, 14)}`,
    slug: toSlug(name),
    name,
    country,
    age,
    role,
    battingStyle,
    bowlingStyle,
    bowlingDiscipline,
    position,
    matches,
    runs,
    battingAvg,
    strikeRate,
    wickets,
    economy,
    rating,
    csvBaseHint,
    ...metrics,
  });
}

// Need `name` inside computeRatings boost lookup — fix inside function call by passing name cleanly:
function recomputeBoost(p) {
  const boost = ICONIC_HYPE_BOOST[p.name] ?? 0;
  const flairBonus =
    (p.strikeRate >= 146 && p.runs >= 1200 ? 4 : 0) +
    (p.wickets >= 180 && p.economy <= 7.6 ? 4 : 0) +
    (p.runs >= 5500 ? 3 : 0) +
    (p.rating >= 92 ? 3 : 0);
  p.fanPulse = Math.min(100, Math.max(32, Math.round(p.rating * 0.84 + boost + flairBonus)));
  if (p.fanPulse >= 93) p.fanPulseLabel = 'Fan Favorite';
  else if (p.fanPulse >= 86) p.fanPulseLabel = 'Clutch Icon';
  else if (p.fanPulse >= 78) p.fanPulseLabel = 'Crowd Puller';
  else if (p.fanPulse >= 68) p.fanPulseLabel = 'Cult Hero';
  else if (p.fanPulse >= 56) p.fanPulseLabel = 'Rising Spark';
  else p.fanPulseLabel = 'Dark Horse';
}
parsedPlayers.forEach(recomputeBoost);

// Pick Set 1 (M1: Marquee Players) - balanced 16 icons (4 Batters, 4 All-Rounders, 4 Bowlers, 4 WKs)
const scoreM1 = (p) => p.fanPulse * 18 + p.fantasyPoints;
const pickedM1Ids = new Set();

for (const r of ['Batter', 'All-Rounder', 'Bowler', 'Wicketkeeper']) {
  const topForRole = parsedPlayers
    .filter((p) => p.role === r && p.rating >= 88)
    .sort((a, b) => scoreM1(b) - scoreM1(a))
    .slice(0, 4);
  for (const p of topForRole) pickedM1Ids.add(p.id);
}

const byImpactDesc = (a, b) =>
  b.fantasyPoints + b.fanPulse * 6 - (a.fantasyPoints + a.fanPulse * 6);

const remaining = parsedPlayers.filter((p) => !pickedM1Ids.has(p.id));
const topBatters = remaining.filter((p) => p.role === 'Batter').sort(byImpactDesc);
const topAllRounders = remaining.filter((p) => p.role === 'All-Rounder').sort(byImpactDesc);
const topWKs = remaining.filter((p) => p.role === 'Wicketkeeper').sort(byImpactDesc);
const topFast = remaining
  .filter((p) => p.role === 'Bowler' && p.bowlingDiscipline === 'Pace')
  .sort(byImpactDesc);
const topSpin = remaining
  .filter((p) => p.role === 'Bowler' && p.bowlingDiscipline === 'Spin')
  .sort(byImpactDesc);

const SET_META = {
  M1: { name: 'Set 1 · Marquee Players', order: 1 },
  BA1: { name: 'Set 2 · Specialist Batters', order: 2 },
  AL1: { name: 'Set 3 · All-Rounders', order: 3 },
  WK1: { name: 'Set 4 · Wicketkeepers', order: 4 },
  FA1: { name: 'Set 5 · Fast Bowlers', order: 5 },
  SP1: { name: 'Set 6 · Spinners', order: 6 },
  UBA: { name: 'Set 7 · Emerging Batters', order: 7 },
  UAL: { name: 'Set 8 · Emerging All-Rounders', order: 8 },
  UWK: { name: 'Set 9 · Emerging Wicketkeepers', order: 9 },
  UFA: { name: 'Set 10 · Emerging Fast Bowlers', order: 10 },
  USP: { name: 'Set 11 · Emerging Spinners', order: 11 },
};

function assignSet(p, setCode) {
  const meta = SET_META[setCode];
  const basePriceLakhs = deriveBasePriceLakhs(setCode, p);
  let starRating = 1;
  if (setCode === 'M1' || p.overallRating >= 93) starRating = 5;
  else if (p.overallRating >= 86 || basePriceLakhs >= 150) starRating = 4;
  else if (p.overallRating >= 79 || basePriceLakhs >= 75) starRating = 3;
  else if (p.overallRating >= 70 || basePriceLakhs >= 50) starRating = 2;
  else starRating = 1;

  const category = starRating >= 4 ? 'Elite' : starRating === 3 ? 'Premium' : 'Base';

  return {
    id: p.id,
    slug: p.slug,
    name: p.name,
    country: p.country,
    age: p.age,
    role: p.role,
    battingStyle: p.battingStyle,
    bowlingStyle: p.bowlingStyle,
    bowlingDiscipline: p.bowlingDiscipline,
    position: p.position,
    category,
    starRating,
    basePriceLakhs,
    battingRating: p.battingRating,
    bowlingRating: p.bowlingRating,
    overallRating: p.overallRating,
    setCode,
    setName: meta.name,
    setOrder: meta.order,
    fantasyPoints: p.fantasyPoints,
    fanPulse: p.fanPulse,
    fanPulseLabel: p.fanPulseLabel,
    matches: p.matches,
    runs: p.runs,
    battingAvg: p.battingAvg,
    strikeRate: p.strikeRate,
    wickets: p.wickets,
    economy: p.economy,
    rating: p.rating,
    isSample: false,
  };
}

const finalPlayers = [
  ...parsedPlayers
    .filter((p) => pickedM1Ids.has(p.id))
    .sort((a, b) => scoreM1(b) - scoreM1(a))
    .map((p) => assignSet(p, 'M1')),
  ...topBatters.slice(0, 24).map((p) => assignSet(p, 'BA1')),
  ...topAllRounders.slice(0, 24).map((p) => assignSet(p, 'AL1')),
  ...topWKs.slice(0, 18).map((p) => assignSet(p, 'WK1')),
  ...topFast.slice(0, 30).map((p) => assignSet(p, 'FA1')),
  ...topSpin.slice(0, 16).map((p) => assignSet(p, 'SP1')),
  ...topBatters.slice(24).map((p) => assignSet(p, 'UBA')),
  ...topAllRounders.slice(24).map((p) => assignSet(p, 'UAL')),
  ...topWKs.slice(18).map((p) => assignSet(p, 'UWK')),
  ...topFast.slice(30).map((p) => assignSet(p, 'UFA')),
  ...topSpin.slice(16).map((p) => assignSet(p, 'USP')),
];

fs.mkdirSync(path.dirname(OUT_JSON), { recursive: true });
fs.writeFileSync(OUT_JSON, JSON.stringify(finalPlayers, null, 2), 'utf8');

const setCounts = {};
for (const p of finalPlayers) {
  setCounts[p.setCode] = (setCounts[p.setCode] || 0) + 1;
}
console.log('Generated players:', finalPlayers.length);
console.log('Set distribution:', setCounts);
console.log('M1 Marquee:', finalPlayers.filter((p) => p.setCode === 'M1').map((p) => `${p.name} (${p.role}, FP=${p.fantasyPoints}, Pulse=${p.fanPulse}, ₹${p.basePriceLakhs}L)`));
