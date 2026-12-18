import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const ROOT = process.cwd();
const ASSETS_DIR = path.join(ROOT, 'public/assets/aistudio');
const BBB_PATH = path.join(ASSETS_DIR, 'ipl_ball_by_ball_2016_2026_5d92384f.csv');
const V5_PATH = path.join(ASSETS_DIR, 'ipl_players_2018_2026-v5_04b55e42.csv');
const OUT_PATH = path.join(ROOT, 'src/data/bot_brain_players.json');

// RFC-4180 style single-line CSV parser supporting quoted fields with commas
function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

// Canonicalize names across spelling variants and whitespace differences
const CANONICAL_NAME_ALIASES = {
  'ravichandaran ashwin': 'ravichandran ashwin',
  'syed khaleel ahmed': 'khaleel ahmed',
  't. natarajan': 't natarajan',
  'natarajan': 't natarajan',
  'varun chakravarthy': 'varun chakaravarthy',
  'philip salt': 'phil salt',
  'patrick cummins': 'pat cummins',
  'christopher morris': 'chris morris',
  'mohammad siraj': 'mohammed siraj',
  'mohd. shami': 'mohammed shami',
  'mohd shami': 'mohammed shami',
  'mohd. arshad khan': 'arshad khan',
  'r. sai kishore': 'sai kishore',
  'r sai kishore': 'sai kishore',
  'rasikh dar': 'rasikh salam',
  'rasikh salam dar': 'rasikh salam',
  'jitesh': 'jitesh sharma',
  'harpreet': 'harpreet brar',
  'yash dayal': 'yash dayal',
  'shashank': 'shashank singh',
  'suryavanshi': 'vaibhav suryavanshi',
  'quinton de kock': 'quinton de kock',
  'faf du plessis': 'faf du plessis',
  'ab de villiers': 'ab de villiers',
  'kl rahul': 'kl rahul',
  'ms dhoni': 'ms dhoni',
  'nitish reddy': 'nitish kumar reddy',
  'k nitish reddy': 'nitish kumar reddy',
  'suyash sharma': 'suyash sharma',
  'lokesh rahul': 'kl rahul',
  'rohit gurunath sharma': 'rohit sharma',
  'surya kumar yadav': 'suryakumar yadav',
  'tilak verma': 'tilak varma',
  'yashasvi bhupendra jaiswal': 'yashasvi jaiswal',
  'vijaykumar vyshak': 'vyshak vijaykumar',
  'manish pande': 'manish pandey',
  'sanju viswanath samson': 'sanju samson',
  'shivam dube': 'shivam dube',
  'dhruv chand jurel': 'dhruv jurel',
  'k. l. rahul': 'kl rahul',
  'm. s. dhoni': 'ms dhoni',
};

function cleanSpaces(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function canonicalName(name) {
  const cleaned = cleanSpaces(name)
    .toLowerCase()
    .replace(/\./g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return CANONICAL_NAME_ALIASES[cleaned] || cleaned;
}

// Explicit mapping from common IPL ball-by-ball abbreviations -> full canonical name
const BBB_EXPLICIT_MAP = {
  'v kohli': 'virat kohli',
  'rg sharma': 'rohit sharma',
  'ms dhoni': 'ms dhoni',
  'jj bumrah': 'jasprit bumrah',
  'hh pandya': 'hardik pandya',
  'kh pandya': 'krunal pandya',
  'ra jadeja': 'ravindra jadeja',
  'sk yadav': 'suryakumar yadav',
  'rr pant': 'rishabh pant',
  'sv samson': 'sanju samson',
  'kl rahul': 'kl rahul',
  'ss iyer': 'shreyas iyer',
  's gill': 'shubman gill',
  'ybk jaiswal': 'yashasvi jaiswal',
  'rd gaikwad': 'ruturaj gaikwad',
  'r ashwin': 'ravichandran ashwin',
  'ys chahal': 'yuzvendra chahal',
  'ar patel': 'axar patel',
  'sp narine': 'sunil narine',
  'ad russell': 'andre russell',
  'ka pollard': 'kieron pollard',
  'ab de villiers': 'ab de villiers',
  'da warner': 'david warner',
  'jc buttler': 'jos buttler',
  'q de kock': 'quinton de kock',
  'f du plessis': 'faf du plessis',
  'gj maxwell': 'glenn maxwell',
  'dj bravo': 'dwayne bravo',
  'sr watson': 'shane watson',
  'sk raina': 'suresh raina',
  'ch gayle': 'chris gayle',
  'b kumar': 'bhuvneshwar kumar',
  'ta boult': 'trent boult',
  'k rabada': 'kagiso rabada',
  'pj cummins': 'pat cummins',
  'ma starc': 'mitchell starc',
  'jr hazlewood': 'josh hazlewood',
  'jc archer': 'jofra archer',
  'mp stoinis': 'marcus stoinis',
  'sm curran': 'sam curran',
  'n pooran': 'nicholas pooran',
  'h klaasen': 'heinrich klaasen',
  'tm head': 'travis head',
  'so hetmyer': 'shimron hetmyer',
  'n rana': 'nitish rana',
  'r parag': 'riyan parag',
  's dube': 'shivam dube',
  'rk singh': 'rinku singh',
  'tilak varma': 'tilak varma',
  'n tilak varma': 'tilak varma',
  'sa yadav': 'suryakumar yadav',
  'i kishan': 'ishan kishan',
  'kd karthik': 'dinesh karthik',
  'pa patel': 'parthiv patel',
  'rv uthappa': 'robin uthappa',
  'am rahane': 'ajinkya rahane',
  's dhawan': 'shikhar dhawan',
  'at rayudu': 'ambati rayudu',
  'mk pandey': 'manish pandey',
  'km jadhav': 'kedar jadhav',
  'harbhajan singh': 'harbhajan singh',
  'a mishra': 'amit mishra',
  'pp chawla': 'piyush chawla',
  'sl malinga': 'lasith malinga',
  'ut yadav': 'umesh yadav',
  'dl chahar': 'deepak chahar',
  'rd chahar': 'rahul chahar',
  'm shami': 'mohammed shami',
  'mohammed shami': 'mohammed shami',
  'mohammed siraj': 'mohammed siraj',
  'm siraj': 'mohammed siraj',
  'a nortje': 'anrich nortje',
  'lh ferguson': 'lockie ferguson',
  'pw hasaranga': 'wanindu hasaranga',
  'pwh de silva': 'wanindu hasaranga',
  'm pathirana': 'matheesha pathirana',
  'cv varun': 'varun chakaravarthy',
  'v chakaravarthy': 'varun chakaravarthy',
  't natarajan': 't natarajan',
  'arshdeep singh': 'arshdeep singh',
  'avesh khan': 'avesh khan',
  'r bishnoi': 'ravi bishnoi',
  'kuldeep yadav': 'kuldeep yadav',
  'sn thakur': 'shardul thakur',
  'vr iyer': 'venkatesh iyer',
  'mm ali': 'moeen ali',
  'ls livingstone': 'liam livingstone',
  'jm bairstow': 'jonny bairstow',
  'pd salt': 'phil salt',
  'dp conway': 'devon conway',
  'r ravindra': 'rachin ravindra',
  'ak markram': 'aiden markram',
  'da miller': 'david miller',
  'th david': 'tim david',
  'm jansen': 'marco jansen',
  'gd phillips': 'glenn phillips',
  't stubbs': 'tristan stubbs',
  'dhruv jurel': 'dhruv jurel',
  'd jurel': 'dhruv jurel',
  'b sai sudharsan': 'sai sudharsan',
  'sai sudharsan': 'sai sudharsan',
  'naman dhir': 'naman dhir',
  'ashutosh sharma': 'ashutosh sharma',
  'shashank singh': 'shashank singh',
  'abhishek sharma': 'abhishek sharma',
  'prabhsimran singh': 'prabhsimran singh',
  'jitesh sharma': 'jitesh sharma',
  'harshit rana': 'harshit rana',
  'hv patel': 'harshal patel',
  'khaleel ahmed': 'khaleel ahmed',
  'kk ahmed': 'khaleel ahmed',
  'm prasidh krishna': 'prasidh krishna',
  'mukesh kumar': 'mukesh kumar',
  'akash deep': 'akash deep',
  'tu deshpande': 'tushar deshpande',
  'wa sundar': 'washington sundar',
  'washington sundar': 'washington sundar',
  'r tewatia': 'rahul tewatia',
  'r tripathi': 'rahul tripathi',
  'ra tripathi': 'rahul tripathi',
  'm shahrukh khan': 'shahrukh khan',
  'a samad': 'abdul samad',
  'ma agarwal': 'mayank agarwal',
  'pp shaw': 'prithvi shaw',
  'd padikkal': 'devdutt padikkal',
  'rm patidar': 'rajat patidar',
  'v shankar': 'vijay shankar',
  'dj hooda': 'deepak hooda',
  'k gowtham': 'krishnappa gowtham',
  'm markande': 'mayank markande',
  'm theekshana': 'maheesh theekshana',
  'noor ahmad': 'noor ahmad',
  'wg jacks': 'will jacks',
  'hc brook': 'harry brook',
  'rutherford': 'sherfane rutherford',
  'se rutherford': 'sherfane rutherford',
  'mj santner': 'mitchell santner',
  'r shepherd': 'romario shepherd',
  'as joseph': 'alzarri joseph',
  'jo holder': 'jason holder',
  'imran tahir': 'imran tahir',
  'ch morris': 'chris morris',
  'aj finch': 'aaron finch',
  'ks williamson': 'kane williamson',
  'g gambhir': 'gautam gambhir',
  'm vijay': 'murali vijay',
  'y singh': 'yuvraj singh',
  'yuvraj singh': 'yuvraj singh',
  'bb mccullum': 'brendon mccullum',
  'cj anderson': 'corey anderson',
  'sw billings': 'sam billings',
  'he van der dussen': 'rassie van der dussen',
  'bm duckett': 'ben duckett',
  'j fraser-mcgurk': 'jake fraser-mcgurk',
  'jf mcgurk': 'jake fraser-mcgurk',
  'jp inglis': 'josh inglis',
  'rd rickelton': 'ryan rickelton',
  'rahmanullah gurbaz': 'rahmanullah gurbaz',
  'r gurbaz': 'rahmanullah gurbaz',
  'shakib al hasan': 'shakib al hasan',
  'rashid khan': 'rashid khan',
  'mhd siraj': 'mohammed siraj',
};

// Known spinner surnames / tokens for classifying BBB bowlers accurately
const KNOWN_SPINNER_NAMES = new Set([
  'rashid khan', 'sunil narine', 'ravichandran ashwin', 'ravindra jadeja', 'axar patel',
  'yuzvendra chahal', 'kuldeep yadav', 'ravi bishnoi', 'varun chakaravarthy', 'wanindu hasaranga',
  'noor ahmad', 'maheesh theekshana', 'rahul chahar', 'piyush chawla', 'amit mishra',
  'harbhajan singh', 'imran tahir', 'shakib al hasan', 'moeen ali', 'glenn maxwell',
  'mitchell santner', 'washington sundar', 'krunal pandya', 'adam zampa', 'tabraiz shamsi',
  'murali kartik', 'karn sharma', 'shreyas gopal', 'mayank markande', 'sai kishore',
  'suyash sharma', 'manav suthar', 'harpreet brar', 'krishnappa gowtham', 'murugan ashwin',
  'shabaz ahmed', 'shahbaz ahmed', 'jayant yadav', 'rahul tewatia', 'riyan parag',
  'liam livingstone', 'will jacks', 'aiden markram', 'glenn phillips', 'abhishek sharma',
  'nitish rana', 'rachin ravindra', 'keshav maharaj', 'mujeeeb ur rahman', 'mujeeb ur rahman',
  'akila dananjaya', 'ish sodhi', 'praveen dubey', 'kulwant khejroliya', 'digvesh rathi',
  'vipraj nigam', 'vignesh puthur', 'allah ghazanfar', 'am ghazanfar', 'adils rashid',
  'adil rashid', 'moin ali', 'prashant veer', 'ajay mandal', 'kuldeep sen', 'tanush kotian',
]);

function parseIndianRupeeNumber(raw) {
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[^0-9.]/g, '');
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : 0;
}

function roundTo2(n) {
  return Math.round(n * 100) / 100;
}

function snapBasePriceLakhs(valCr) {
  const lakhs = Math.round(valCr * 100);
  if (lakhs >= 175) return 200;
  if (lakhs >= 125) return 150;
  if (lakhs >= 90) return 100;
  if (lakhs >= 65) return 75;
  if (lakhs >= 40) return 50;
  return 30;
}

function slugify(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function normalizeRoleFromAuction(rawRole) {
  const r = String(rawRole || '').toLowerCase();
  if (r.includes('wicket') || r.includes('keeper') || r === 'wk') return 'Wicketkeeper';
  if (r.includes('all')) return 'All-Rounder';
  if (r.includes('bowl')) return 'Bowler';
  return 'Batter';
}

function computeStarRating(overall) {
  if (overall >= 92) return 5;
  if (overall >= 84) return 4;
  if (overall >= 76) return 3;
  if (overall >= 68) return 2;
  return 1;
}

const FRANCHISE_NORMALIZER = [
  { match: ['chennai super kings', 'csk'], id: 'team_csk', code: 'CSK' },
  { match: ['mumbai indians', 'mi'], id: 'team_mi', code: 'MI' },
  { match: ['royal challengers', 'rcb'], id: 'team_rcb', code: 'RCB' },
  { match: ['kolkata knight riders', 'kkr'], id: 'team_kkr', code: 'KKR' },
  { match: ['sunrisers hyderabad', 'srh'], id: 'team_srh', code: 'SRH' },
  { match: ['rajasthan royals', 'rr'], id: 'team_rr', code: 'RR' },
  { match: ['delhi capitals', 'delhi daredevils', 'dc'], id: 'team_dc', code: 'DC' },
  { match: ['punjab kings', 'kings xi punjab', 'pbks', 'kxip'], id: 'team_pbks', code: 'PBKS' },
  { match: ['gujarat titans', 'gt'], id: 'team_gt', code: 'GT' },
  { match: ['lucknow super giants', 'lsg'], id: 'team_lsg', code: 'LSG' },
];

function normalizeFranchise(rawTeam) {
  const lower = cleanSpaces(rawTeam).toLowerCase();
  if (!lower) return null;
  for (const f of FRANCHISE_NORMALIZER) {
    if (f.match.some((m) => lower.includes(m))) {
      return { id: f.id, code: f.code };
    }
  }
  return null;
}

const SET_NAMES = {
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
const SET_ORDER = ['M1', 'BA1', 'AL1', 'WK1', 'FA1', 'SP1', 'UBA', 'UAL', 'UWK', 'UFA', 'USP'];

async function main() {
  const publicPlayersDir = path.join(ROOT, 'public/players');
  const existingPortraits = new Set(
    fs.existsSync(publicPlayersDir) ? fs.readdirSync(publicPlayersDir) : [],
  );

  // 1. Parse v5 base player catalog (300 players)
  const v5Lines = fs.readFileSync(V5_PATH, 'utf8').trim().split(/\r?\n/);
  const v5Headers = parseCsvLine(v5Lines[0]);
  const baseCatalog = new Map(); // canonicalName -> player seed
  let idxCounter = 1;

  for (let i = 1; i < v5Lines.length; i++) {
    const cols = parseCsvLine(v5Lines[i]);
    if (cols.length < 10) continue;
    const row = {};
    v5Headers.forEach((h, idx) => (row[h.toLowerCase()] = cols[idx] ?? ''));

    const name = cleanSpaces(row['player name']);
    if (!name) continue;
    const canon = canonicalName(name);
    const slug = slugify(name);
    const roleRaw = row.role || 'Batter';
    const role = normalizeRoleFromAuction(roleRaw);
    const country = cleanSpaces(row.country || 'India');
    const batStyleRaw = row['batting style'] || 'Right-hand';
    const battingStyle = batStyleRaw.includes('Bat') ? batStyleRaw : `${batStyleRaw} Bat`;
    const bowlStyleRaw = row['bowling-style'] || '';
    const isSpin =
      KNOWN_SPINNER_NAMES.has(canon) ||
      /spin|orth|leg|off|chinaman/i.test(bowlStyleRaw);
    const bowlingDiscipline =
      role === 'Batter' || role === 'Wicketkeeper'
        ? isSpin
          ? 'Spin'
          : 'None'
        : isSpin
          ? 'Spin'
          : 'Pace';
    const bowlingStyle =
      role === 'Wicketkeeper'
        ? 'Wicketkeeper'
        : bowlingDiscipline === 'Spin'
          ? 'Spin'
          : bowlStyleRaw.includes('Right-arm') || bowlStyleRaw.includes('Left-arm')
            ? `${bowlStyleRaw} ${role === 'Batter' ? 'Part-time' : 'Pace'}`
            : role === 'Batter'
              ? 'Right-arm Part-time'
              : 'Right-arm Pace';

    const bpText = String(row.baseprice || '50 L').toLowerCase();
    const bpLakhs = bpText.includes('cr')
      ? Math.round(parseFloat(bpText) * 100)
      : Math.round(parseFloat(bpText) || 50);

    const matches = Number(row.t20_matches) || 0;
    const runs = Number(row.t20_runs) || 0;
    const battingAvg = Number(row.t20_bat_avg) || 0;
    const strikeRate = Number(row.t20_strike_rate) || 0;
    const wickets = Number(row.t20_wickets) || 0;
    const economy = Number(row.t20_economy) || 0;
    const seedRating = Math.min(97, Math.max(55, Math.round(Number(row.rating) || 74)));
    const idPrefix = String(idxCounter++).padStart(3, '0');
    const shortSlug = slug.slice(0, 14).replace(/_$/, '');

    const portraitFile = existingPortraits.has(`${slug}.png`)
      ? `/players/${slug}.png`
      : existingPortraits.has(`${slug}.webp`)
        ? `/players/${slug}.webp`
        : undefined;

    baseCatalog.set(canon, {
      id: `ipl_${idPrefix}_${shortSlug}`,
      slug,
      name,
      canon,
      country,
      age: Math.min(39, Math.max(19, Math.round(21 + matches / 26))),
      role,
      battingStyle,
      bowlingStyle,
      bowlingDiscipline,
      position: row.position || 'Middle-order',
      seedBasePriceLakhs: snapBasePriceLakhs(bpLakhs / 100),
      v5Matches: matches,
      v5Runs: runs,
      v5Avg: battingAvg,
      v5Sr: strikeRate,
      v5Wickets: wickets,
      v5Econ: economy,
      seedRating,
      imageUrl: portraitFile,
      fromV5: true,
    });
  }

  // 2. Parse all 14 IPL Auction CSVs (2013–2026)
  const auctionHistory = new Map(); // canonical -> { pricesCr: [], years: [], latestBaseCr, nationality, role, teamName }
  const auctionFiles = fs
    .readdirSync(ASSETS_DIR)
    .filter((f) => /^IPL_Auction_\d{4}_Sold_Player/.test(f) && f.endsWith('.csv'))
    .sort();

  for (const file of auctionFiles) {
    const yearMatch = file.match(/(\d{4})/);
    const year = yearMatch ? Number(yearMatch[1]) : 2024;
    const lines = fs.readFileSync(path.join(ASSETS_DIR, file), 'utf8').trim().split(/\r?\n/);
    if (lines.length < 2) continue;
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());

    for (let i = 1; i < lines.length; i++) {
      const cols = parseCsvLine(lines[i]);
      if (cols.length < 4) continue;
      const row = {};
      headers.forEach((h, idx) => (row[h] = cols[idx] ?? ''));

      const rawName = cleanSpaces(row.name || cols[1] || '');
      if (!rawName) continue;
      const canon = canonicalName(rawName);

      let soldCr = 0;
      let baseCr = 0;
      if (row['price in $'] !== undefined) {
        const usd = parseIndianRupeeNumber(row['price in $']);
        soldCr = roundTo2((usd * 55) / 1e7); // 2013 INR/USD approx 55
      } else if (row['winning bid in rs'] !== undefined) {
        soldCr = roundTo2(parseIndianRupeeNumber(row['winning bid in rs']) / 1e7);
        baseCr = roundTo2(parseIndianRupeeNumber(row['baseprices in rs']) / 1e7);
      } else if (row['price in rs'] !== undefined) {
        soldCr = roundTo2(parseIndianRupeeNumber(row['price in rs']) / 1e7);
      }

      if (soldCr <= 0) continue;

      const entry = auctionHistory.get(canon) || {
        displayName: rawName,
        pricesCr: [],
        recentPricesCr: [],
        years: [],
        latestBaseCr: 0,
        nationality: '',
        role: '',
        capped: '',
        latestTeam: null,
        latestTeamYear: 0,
      };

      entry.pricesCr.push(soldCr);
      if (year >= 2022) entry.recentPricesCr.push(soldCr);
      entry.years.push(year);
      if (baseCr > 0) entry.latestBaseCr = baseCr;
      if (row.nationality) entry.nationality = cleanSpaces(row.nationality);
      if (row.role) entry.role = cleanSpaces(row.role);
      if (row['capped/uncapped']) entry.capped = cleanSpaces(row['capped/uncapped']);
      const rawTeam = row.teamname || row.team || row['team name'] || '';
      const normTeam = normalizeFranchise(rawTeam);
      if (normTeam && year >= entry.latestTeamYear) {
        entry.latestTeam = normTeam;
        entry.latestTeamYear = year;
      }
      auctionHistory.set(canon, entry);
    }
  }

  // Add top recent 2025/2026 auction signings that weren't in v5 (limit to active notable names)
  for (const [canon, hist] of auctionHistory.entries()) {
    if (baseCatalog.has(canon)) continue;
    const latestYear = Math.max(...hist.years);
    const maxPrice = Math.max(...hist.pricesCr);
    if (latestYear >= 2025 && maxPrice >= 1.5 && baseCatalog.size < 360) {
      const slug = slugify(hist.displayName);
      const role = normalizeRoleFromAuction(hist.role || 'Batter');
      const isSpin = KNOWN_SPINNER_NAMES.has(canon);
      const idPrefix = String(idxCounter++).padStart(3, '0');
      const shortSlug = slug.slice(0, 14).replace(/_$/, '');
      baseCatalog.set(canon, {
        id: `ipl_${idPrefix}_${shortSlug}`,
        slug,
        name: hist.displayName,
        canon,
        country: hist.nationality.toLowerCase() === 'overseas' ? 'Overseas' : 'India',
        age: 24,
        role,
        battingStyle: 'Right-hand Bat',
        bowlingStyle:
          role === 'Wicketkeeper'
            ? 'Wicketkeeper'
            : isSpin
              ? 'Right-arm Spin'
              : role === 'Bowler' || role === 'All-Rounder'
                ? 'Right-arm Pace'
                : 'Right-arm Part-time',
        bowlingDiscipline: isSpin ? 'Spin' : role === 'Bowler' || role === 'All-Rounder' ? 'Pace' : 'None',
        position: role === 'Bowler' ? 'Lower-order' : 'Middle-order',
        seedBasePriceLakhs: snapBasePriceLakhs(hist.latestBaseCr || maxPrice * 0.25),
        v5Matches: 25,
        v5Runs: role === 'Bowler' ? 85 : 640,
        v5Avg: role === 'Bowler' ? 11.2 : 25.4,
        v5Sr: role === 'Bowler' ? 112 : 141.5,
        v5Wickets: role === 'Batter' || role === 'Wicketkeeper' ? 0 : 28,
        v5Econ: role === 'Batter' || role === 'Wicketkeeper' ? 0 : 8.15,
        seedRating: maxPrice >= 8 ? 82 : maxPrice >= 4 ? 77 : 72,
        imageUrl: undefined,
        fromV5: false,
      });
    }
  }

  // Build fuzzy lookup from BBB abbreviations ("RG Sharma", "LMP Simmons") to canonical catalog names
  const surnameInitialIndex = new Map(); // "sharma|r" -> [canon...]
  const exactFullIndex = new Map(); // "rohit sharma" -> canon
  for (const [canon] of baseCatalog.entries()) {
    exactFullIndex.set(canon, canon);
    const parts = canon.split(' ');
    if (parts.length >= 2) {
      const surname = parts[parts.length - 1];
      const firstInit = parts[0][0];
      const key = `${surname}|${firstInit}`;
      const list = surnameInitialIndex.get(key) || [];
      list.push(canon);
      surnameInitialIndex.set(key, list);
    }
  }

  const bbbResolutionCache = new Map();
  function resolveBbbPlayer(rawName) {
    const clean = cleanSpaces(rawName).toLowerCase().replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return null;
    if (bbbResolutionCache.has(clean)) return bbbResolutionCache.get(clean);

    let resolved = BBB_EXPLICIT_MAP[clean] || exactFullIndex.get(clean) || CANONICAL_NAME_ALIASES[clean] || null;
    if (!resolved || !baseCatalog.has(resolved)) {
      const parts = clean.split(' ');
      if (parts.length >= 2) {
        const surname = parts[parts.length - 1];
        const firstInit = parts[0][0];
        const candidates = surnameInitialIndex.get(`${surname}|${firstInit}`);
        if (candidates && candidates.length === 1) {
          resolved = candidates[0];
        } else if (candidates && candidates.length > 1 && parts[0].length > 1) {
          const prefixMatch = candidates.find((c) => c.startsWith(parts[0].slice(0, 2)));
          if (prefixMatch) resolved = prefixMatch;
        }
      }
    }
    if (resolved && !baseCatalog.has(resolved)) resolved = null;
    bbbResolutionCache.set(clean, resolved);
    return resolved;
  }

  // Classify every BBB bowler as Pace or Spin
  function isBowlerSpin(rawBowlerName) {
    const canon = resolveBbbPlayer(rawBowlerName);
    if (canon) {
      if (KNOWN_SPINNER_NAMES.has(canon)) return true;
      const seed = baseCatalog.get(canon);
      if (seed?.bowlingDiscipline === 'Spin') return true;
      if (seed?.bowlingDiscipline === 'Pace') return false;
    }
    const lower = rawBowlerName.toLowerCase();
    for (const s of KNOWN_SPINNER_NAMES) {
      if (lower === s) return true;
    }
    return false;
  }

  // 3. Stream ipl_ball_by_ball_2016_2026_5d92384f.csv
  const batStats = new Map();
  const bowlStats = new Map();
  function ensureBat(canon) {
    let s = batStats.get(canon);
    if (!s) {
      s = {
        matches: new Set(),
        runs: 0,
        balls: 0,
        fours: 0,
        sixes: 0,
        outs: 0,
        ppBalls: 0,
        ppRuns: 0,
        midBalls: 0,
        midRuns: 0,
        deathBalls: 0,
        deathRuns: 0,
        vsSpinBalls: 0,
        vsSpinRuns: 0,
        vsSpinOuts: 0,
        vsPaceBalls: 0,
        vsPaceRuns: 0,
        vsPaceOuts: 0,
      };
      batStats.set(canon, s);
    }
    return s;
  }
  function ensureBowl(canon) {
    let s = bowlStats.get(canon);
    if (!s) {
      s = {
        matches: new Set(),
        balls: 0,
        runsConceded: 0,
        wickets: 0,
        dots: 0,
        ppBalls: 0,
        ppRuns: 0,
        ppWkts: 0,
        midBalls: 0,
        midRuns: 0,
        midWkts: 0,
        deathBalls: 0,
        deathRuns: 0,
        deathWkts: 0,
      };
      bowlStats.set(canon, s);
    }
    return s;
  }

  const rl = readline.createInterface({
    input: fs.createReadStream(BBB_PATH, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let bbbHeaders = null;
  let colIdx = {};
  let rowCount = 0;

  const bbbLatestTeam = new Map(); // canon -> { season, team }
  function recordBbbTeam(canon, seasonNum, rawTeamName) {
    if (!canon || !Number.isFinite(seasonNum)) return;
    const norm = normalizeFranchise(rawTeamName);
    if (!norm) return;
    const prev = bbbLatestTeam.get(canon);
    if (!prev || seasonNum >= prev.season) {
      bbbLatestTeam.set(canon, { season: seasonNum, team: norm });
    }
  }

  for await (const line of rl) {
    if (!line) continue;
    const cols = parseCsvLine(line);
    if (!bbbHeaders) {
      bbbHeaders = cols;
      bbbHeaders.forEach((h, i) => (colIdx[h] = i));
      continue;
    }
    rowCount++;

    const matchId = cols[colIdx.match_id];
    const seasonYear = Number(cols[colIdx.season]) || 0;
    const battingTeamRaw = cols[colIdx.batting_team] || '';
    const bowlingTeamRaw = cols[colIdx.bowling_team] || '';
    const phase = cols[colIdx.phase] || 'Middle';
    const batterRaw = cols[colIdx.batter];
    const bowlerRaw = cols[colIdx.bowler];
    const batterRuns = Number(cols[colIdx.batter_runs]) || 0;
    const extraRuns = Number(cols[colIdx.extra_runs]) || 0;
    const totalRuns = Number(cols[colIdx.total_runs]) || 0;
    const extraType = cols[colIdx.extra_type] || '';
    const isLegal = cols[colIdx.is_legal_ball] === 'True';
    const isFour = cols[colIdx.is_four] === 'True';
    const isSix = cols[colIdx.is_six] === 'True';
    const isDot = cols[colIdx.is_dot] === 'True';
    const isWicket = cols[colIdx.is_wicket] === 'True';
    const playerOutRaw = cols[colIdx.player_out] || '';
    const bowlerWicket = cols[colIdx.bowler_wicket] === 'True';

    const batterCanon = resolveBbbPlayer(batterRaw);
    const bowlerCanon = resolveBbbPlayer(bowlerRaw);
    const playerOutCanon = playerOutRaw ? resolveBbbPlayer(playerOutRaw) : null;
    if (batterCanon) recordBbbTeam(batterCanon, seasonYear, battingTeamRaw);
    if (bowlerCanon) recordBbbTeam(bowlerCanon, seasonYear, bowlingTeamRaw);
    const spinBall = isBowlerSpin(bowlerRaw);
    const isWide = extraType === 'wides';
    const isLegByeOrBye = extraType === 'legbyes' || extraType === 'byes';

    if (batterCanon) {
      const bs = ensureBat(batterCanon);
      bs.matches.add(matchId);
      bs.runs += batterRuns;
      if (!isWide) bs.balls += 1;
      if (isFour) bs.fours += 1;
      if (isSix) bs.sixes += 1;

      if (phase === 'Powerplay') {
        if (!isWide) bs.ppBalls += 1;
        bs.ppRuns += batterRuns;
      } else if (phase === 'Death') {
        if (!isWide) bs.deathBalls += 1;
        bs.deathRuns += batterRuns;
      } else {
        if (!isWide) bs.midBalls += 1;
        bs.midRuns += batterRuns;
      }

      if (spinBall) {
        if (!isWide) bs.vsSpinBalls += 1;
        bs.vsSpinRuns += batterRuns;
      } else {
        if (!isWide) bs.vsPaceBalls += 1;
        bs.vsPaceRuns += batterRuns;
      }

      if (isWicket && playerOutCanon === batterCanon) {
        bs.outs += 1;
        if (spinBall) bs.vsSpinOuts += 1;
        else bs.vsPaceOuts += 1;
      }
    }

    if (bowlerCanon) {
      const bw = ensureBowl(bowlerCanon);
      bw.matches.add(matchId);
      if (isLegal) bw.balls += 1;
      const bowlerChargedRuns = isLegByeOrBye ? 0 : totalRuns;
      bw.runsConceded += bowlerChargedRuns;
      if (bowlerWicket) bw.wickets += 1;
      if (isDot && isLegal) bw.dots += 1;

      if (phase === 'Powerplay') {
        if (isLegal) bw.ppBalls += 1;
        bw.ppRuns += bowlerChargedRuns;
        if (bowlerWicket) bw.ppWkts += 1;
      } else if (phase === 'Death') {
        if (isLegal) bw.deathBalls += 1;
        bw.deathRuns += bowlerChargedRuns;
        if (bowlerWicket) bw.deathWkts += 1;
      } else {
        if (isLegal) bw.midBalls += 1;
        bw.midRuns += bowlerChargedRuns;
        if (bowlerWicket) bw.midWkts += 1;
      }
    }
  }

  // 4. Assemble final player objects
  const finalPlayers = [];
  for (const [canon, seed] of baseCatalog.entries()) {
    const bs = batStats.get(canon);
    const bw = bowlStats.get(canon);
    const ah = auctionHistory.get(canon);

    // Auction Valuation
    let fairPriceCr = 0;
    let maxPriceCr = 0;
    let minPriceCr = 0;
    let auctionAppearances = 0;
    if (ah && ah.pricesCr.length > 0) {
      auctionAppearances = ah.pricesCr.length;
      const sorted = [...ah.pricesCr].sort((a, b) => a - b);
      maxPriceCr = roundTo2(sorted[sorted.length - 1]);
      minPriceCr = roundTo2(sorted[0]);
      const sourceArr = ah.recentPricesCr.length > 0 ? ah.recentPricesCr : sorted;
      const recSorted = [...sourceArr].sort((a, b) => a - b);
      const mid = Math.floor(recSorted.length / 2);
      const medianCr =
        recSorted.length % 2 === 1
          ? recSorted[mid]
          : (recSorted[mid - 1] + recSorted[mid]) / 2;
      fairPriceCr = roundTo2(medianCr);
    } else {
      // Derive fair market value from tier/rating if player was never sold under this exact name (e.g. retained icons)
      const fallbackCr =
        seed.seedRating >= 94
          ? 16.5
          : seed.seedRating >= 90
            ? 12.5
            : seed.seedRating >= 85
              ? 8.5
              : seed.seedRating >= 80
                ? 5.2
                : seed.seedRating >= 75
                  ? 2.8
                  : 0.9;
      fairPriceCr = fallbackCr;
      maxPriceCr = roundTo2(fallbackCr * 1.4);
      minPriceCr = roundTo2(Math.max(0.3, fallbackCr * 0.5));
    }

    // Batting stats blending real BBB + T20 career context
    const bbbBalls = bs?.balls ?? 0;
    const bbbRuns = bs?.runs ?? 0;
    const bbbFours = bs?.fours ?? 0;
    const bbbSixes = bs?.sixes ?? 0;
    const bbbOuts = bs?.outs ?? 0;
    const bbbSr = bbbBalls >= 30 ? roundTo2((bbbRuns / bbbBalls) * 100) : seed.v5Sr;
    const bbbAvg = bbbOuts >= 3 ? roundTo2(bbbRuns / bbbOuts) : seed.v5Avg;

    // Bowling stats
    const bwBalls = bw?.balls ?? 0;
    const bwRuns = bw?.runsConceded ?? 0;
    const bwWkts = bw?.wickets ?? 0;
    const bwEcon = bwBalls >= 30 ? roundTo2((bwRuns / bwBalls) * 6) : seed.v5Econ;

    // Batting rating (45–96)
    let batRating = seed.seedRating;
    if (seed.role === 'Bowler') {
      const bbbBoost = bbbRuns >= 150 ? Math.min(18, Math.round(bbbRuns / 30)) : 0;
      batRating = Math.min(72, Math.max(45, 45 + bbbBoost));
    } else {
      const effectiveSr = bbbBalls >= 60 ? bbbSr : seed.v5Sr || 125;
      const effectiveAvg = bbbBalls >= 60 ? bbbAvg : seed.v5Avg || 24;
      const srScore = Math.min(40, Math.max(0, (effectiveSr - 108) * 0.58));
      const avgScore = Math.min(34, Math.max(0, (effectiveAvg - 14) * 1.05));
      const volBonus = Math.min(14, Math.round(Math.log1p(bbbRuns || seed.v5Runs) * 1.4));
      const computedBat = Math.round(45 + (srScore + avgScore + volBonus) * 0.56);
      batRating = Math.min(96, Math.max(48, Math.round(computedBat * 0.55 + seed.seedRating * 0.45)));
    }

    // Bowling rating (45–96)
    let bowlRating = 45;
    if (seed.role === 'Batter' || seed.role === 'Wicketkeeper') {
      bowlRating = bwWkts >= 5 ? Math.min(68, 46 + bwWkts) : 45;
    } else {
      const effectiveEcon = bwBalls >= 60 ? bwEcon : seed.v5Econ || 8.4;
      const econScore = Math.min(38, Math.max(0, (10.5 - effectiveEcon) * 9.5));
      const wktRate = bwBalls >= 60 ? (bwWkts / bwBalls) * 24 : Math.min(1.5, seed.v5Wickets / 120);
      const strikeScore = Math.min(30, wktRate * 16);
      const volBonus = Math.min(16, Math.round(Math.log1p(bwWkts || seed.v5Wickets) * 2.3));
      const computedBowl = Math.round(46 + (econScore + strikeScore + volBonus) * 0.58);
      bowlRating = Math.min(96, Math.max(48, Math.round(computedBowl * 0.55 + seed.seedRating * 0.45)));
    }

    // Overall rating weighted by primary role (52–96)
    let overallRating = seed.seedRating;
    if (seed.role === 'Bowler') {
      overallRating = Math.round(bowlRating * 0.85 + batRating * 0.15);
    } else if (seed.role === 'All-Rounder') {
      overallRating = Math.round(Math.max(batRating, bowlRating) * 0.58 + Math.min(batRating, bowlRating) * 0.42 + 4);
    } else {
      overallRating = Math.round(batRating * 0.92 + bowlRating * 0.08);
    }
    overallRating = Math.min(96, Math.max(54, Math.round(overallRating * 0.55 + seed.seedRating * 0.45)));
    const starRating = computeStarRating(overallRating);

    // Primary Batting & Bowling Phases from BBB ball shares
    let primaryBatPhase = 'Middle Order';
    if (seed.position?.toLowerCase().includes('open')) primaryBatPhase = 'Opener';
    else if (seed.position?.toLowerCase().includes('lower')) primaryBatPhase = 'Finisher';

    if (bs && bbbBalls >= 60 && seed.role !== 'Bowler') {
      const ppShare = bs.ppBalls / bbbBalls;
      const deathShare = bs.deathBalls / bbbBalls;
      if (ppShare >= 0.42) primaryBatPhase = 'Opener';
      else if (deathShare >= 0.34) primaryBatPhase = 'Finisher';
      else primaryBatPhase = 'Middle Order';
    }

    let primaryBowlPhase = 'Middle';
    if (bw && bwBalls >= 48) {
      if (bw.deathBalls / bwBalls >= 0.32) primaryBowlPhase = 'Death';
      else if (bw.ppBalls / bwBalls >= 0.36) primaryBowlPhase = 'Powerplay';
      else primaryBowlPhase = 'Middle';
    } else if (seed.bowlingDiscipline === 'Pace') {
      primaryBowlPhase = overallRating >= 85 ? 'Death' : 'Powerplay';
    } else if (seed.bowlingDiscipline === 'Spin') {
      primaryBowlPhase = 'Middle';
    }

    // Matchup Tags (vs Spin / vs Pace from BBB splits)
    const vsSpinSr = bs && bs.vsSpinBalls >= 24 ? (bs.vsSpinRuns / bs.vsSpinBalls) * 100 : null;
    const vsSpinAvg = bs && bs.vsSpinOuts >= 2 ? bs.vsSpinRuns / bs.vsSpinOuts : null;
    const vsPaceSr = bs && bs.vsPaceBalls >= 24 ? (bs.vsPaceRuns / bs.vsPaceBalls) * 100 : null;
    const vsPaceAvg = bs && bs.vsPaceOuts >= 2 ? bs.vsPaceRuns / bs.vsPaceOuts : null;

    let vsSpinTag = 'Balanced vs Spin';
    if (vsSpinSr !== null) {
      if (vsSpinSr >= 138 && (vsSpinAvg === null || vsSpinAvg >= 26)) vsSpinTag = 'Strong vs Spin';
      else if (vsSpinSr <= 116 || (vsSpinAvg !== null && vsSpinAvg <= 18)) vsSpinTag = 'Weak vs Spin';
    }

    let vsPaceTag = 'Balanced vs Pace';
    if (vsPaceSr !== null) {
      if (vsPaceSr >= 142 && (vsPaceAvg === null || vsPaceAvg >= 25)) vsPaceTag = 'Strong vs Pace';
      else if (vsPaceSr <= 122 || (vsPaceAvg !== null && vsPaceAvg <= 17)) vsPaceTag = 'Weak vs Pace';
    }

    // Fantasy Points (0–100 rating) & Fan Pulse (0–10 rating)
    const totalMatches = Math.max(seed.v5Matches, bs?.matches.size ?? 0, bw?.matches.size ?? 0);
    const totalRuns = Math.max(seed.v5Runs, bbbRuns);
    const totalWkts = Math.max(seed.v5Wickets, bwWkts);
    const rawFp =
      totalRuns * 0.14 +
      totalWkts * 3.8 +
      totalMatches * 0.9 +
      bbbSixes * 2.2 +
      bbbFours * 1.1 +
      Math.max(0, overallRating - 55) * 14;
    const fpNormalized = Math.round(28 + Math.min(1, Math.sqrt(Math.max(0, rawFp) / 4250)) * 70);
    const fantasyPoints = Math.min(100, Math.max(20, Math.round(fpNormalized * 0.72 + overallRating * 0.28)));

    const pricePulseBoost = Math.min(18, Math.round(fairPriceCr * 1.1));
    const fanPulseRaw100 = Math.min(
      100,
      Math.max(32, Math.round(overallRating * 0.72 + pricePulseBoost + (seed.imageUrl ? 6 : 0))),
    );
    const fanPulse = Math.min(10, Math.max(1, Number((fanPulseRaw100 / 10).toFixed(1))));

    const basePriceLakhs = seed.seedBasePriceLakhs || snapBasePriceLakhs(fairPriceCr * 0.25);
    const isOverseas = seed.country.toLowerCase() !== 'india';

    const bbbTeam = bbbLatestTeam.get(canon);
    let previousTeam = null;
    if (ah?.latestTeam && (!bbbTeam || ah.latestTeamYear >= bbbTeam.season)) {
      previousTeam = ah.latestTeam;
    } else if (bbbTeam?.team) {
      previousTeam = bbbTeam.team;
    }

    finalPlayers.push({
      id: seed.id,
      slug: seed.slug,
      name: seed.name,
      country: seed.country,
      isOverseas,
      age: seed.age,
      role: seed.role,
      battingStyle: seed.battingStyle,
      bowlingStyle: seed.bowlingStyle,
      bowlingDiscipline: seed.bowlingDiscipline,
      position: seed.position,
      category: starRating >= 4 ? 'Elite' : starRating === 3 ? 'Premium' : 'Base',
      starRating,
      basePriceLakhs,
      battingRating: batRating,
      bowlingRating: bowlRating,
      overallRating,
      fairPriceCr,
      maxPriceCr,
      minPriceCr,
      auctionAppearances,
      primaryBatPhase,
      primaryBowlPhase,
      vsSpinTag,
      vsPaceTag,
      vsSpinSr: vsSpinSr !== null ? roundTo2(vsSpinSr) : undefined,
      vsPaceSr: vsPaceSr !== null ? roundTo2(vsPaceSr) : undefined,
      previousTeamId: previousTeam?.id,
      previousTeamCode: previousTeam?.code,
      fantasyPoints,
      fanPulse,
      fanPulseLabel:
        fanPulse >= 9.0
          ? 'Fan Favorite'
          : fanPulse >= 8.3
            ? 'Clutch Icon'
            : fanPulse >= 7.5
              ? 'Crowd Puller'
              : fanPulse >= 6.5
                ? 'Cult Hero'
                : fanPulse >= 5.5
                  ? 'Rising Spark'
                  : 'Dark Horse',
      matches: totalMatches,
      runs: bbbRuns > 0 ? bbbRuns : seed.v5Runs,
      balls: bbbBalls,
      fours: bbbFours,
      sixes: bbbSixes,
      battingAvg: bbbAvg,
      strikeRate: bbbSr,
      runsConceded: bwRuns,
      ballsBowled: bwBalls,
      wickets: bwWkts > 0 ? bwWkts : seed.v5Wickets,
      economy: bwEcon,
      rating: overallRating,
      isSample: false,
      imageUrl: seed.imageUrl,
    });
  }

  // 5. Assign Official IPL Auction Sets (M1, BA1, AL1, WK1, FA1, SP1, UBA, UAL, UWK, UFA, USP)
  // Top 18 overall + fanPulse + fairPrice -> M1 Marquee
  const ranked = [...finalPlayers].sort(
    (a, b) =>
      b.overallRating * 2 +
      b.fanPulse * 10 +
      b.fairPriceCr * 2 -
      (a.overallRating * 2 + a.fanPulse * 10 + a.fairPriceCr * 2),
  );
  const marqueeIds = new Set(ranked.slice(0, 18).map((p) => p.id));

  for (const p of finalPlayers) {
    let setCode = 'UBA';
    if (marqueeIds.has(p.id)) {
      setCode = 'M1';
    } else if (p.overallRating >= 80 || p.fairPriceCr >= 4.0) {
      if (p.role === 'Batter') setCode = 'BA1';
      else if (p.role === 'All-Rounder') setCode = 'AL1';
      else if (p.role === 'Wicketkeeper') setCode = 'WK1';
      else setCode = p.bowlingDiscipline === 'Spin' ? 'SP1' : 'FA1';
    } else {
      if (p.role === 'Batter') setCode = 'UBA';
      else if (p.role === 'All-Rounder') setCode = 'UAL';
      else if (p.role === 'Wicketkeeper') setCode = 'UWK';
      else setCode = p.bowlingDiscipline === 'Spin' ? 'USP' : 'UFA';
    }
    p.setCode = setCode;
    p.setName = SET_NAMES[setCode];
    p.setOrder = SET_ORDER.indexOf(setCode) + 1;
  }

  finalPlayers.sort(
    (a, b) =>
      a.setOrder - b.setOrder ||
      b.overallRating - a.overallRating ||
      b.fantasyPoints - a.fantasyPoints,
  );

  fs.writeFileSync(OUT_PATH, JSON.stringify(finalPlayers, null, 2), 'utf8');

  const setCounts = {};
  let bbbBatMatched = 0;
  let bbbBowlMatched = 0;
  let auctionMatched = 0;
  for (const p of finalPlayers) {
    setCounts[p.setCode] = (setCounts[p.setCode] || 0) + 1;
    if (p.balls > 0) bbbBatMatched++;
    if (p.ballsBowled > 0) bbbBowlMatched++;
    if (p.auctionAppearances > 0) auctionMatched++;
  }

  console.log(`Processed ${rowCount.toLocaleString()} BBB rows.`);
  console.log(`Output ${finalPlayers.length} players -> ${path.relative(ROOT, OUT_PATH)}`);
  console.log(
    `Coverage: auctionMatched=${auctionMatched}, bbbBatMatched=${bbbBatMatched}, bbbBowlMatched=${bbbBowlMatched}`,
  );
  console.log('Set counts:', setCounts);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
