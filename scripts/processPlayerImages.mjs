#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config({ quiet: true });

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'raw_images');
const DUPLICATES_DIR = path.join(RAW_DIR, '_duplicates');
const UNMATCHED_DIR = path.join(RAW_DIR, '_unmatched');
const PLAYERS_JSON_PATH = path.join(ROOT, 'src', 'data', 'players.json');
const PLAYERS_TS_PATH = path.join(ROOT, 'src', 'data', 'playersData.ts');
const MANIFEST_PATH = path.join(ROOT, 'src', 'data', 'playerImages.json');
const PUBLIC_PLAYERS_DIR = path.join(ROOT, 'public', 'players');

const IMAGE_EXTENSIONS = new Set([
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.avif',
  '.bmp',
  '.tif',
  '.tiff',
  '.gif',
]);

const GENERIC_STEMS = new Set([
  'download',
  'image',
  'img',
  'photo',
  'pic',
  'picture',
  'screenshot',
  'screen shot',
  'whatsapp image',
  'untitled',
  'unknown',
  'avatar',
  'player',
  'portrait',
  'file',
  'test',
]);

const PLAYER_ALIASES = new Map([
  ['srikar bharat', 'ks bharat'],
  ['kona srikar bharat', 'ks bharat'],
  ['yuzi chahal', 'yuzvendra chahal'],
  ['yuzvendra singh chahal', 'yuzvendra chahal'],
  ['ms dhoni', 'ms dhoni'],
  ['mahendra singh dhoni', 'ms dhoni'],
  ['kl rahul', 'kl rahul'],
  ['lokesh rahul', 'kl rahul'],
  ['ab de villiers', 'ab de villiers'],
  ['abd', 'ab de villiers'],
  ['sky', 'suryakumar yadav'],
  ['surya kumar yadav', 'suryakumar yadav'],
  ['mohammad shami', 'mohammed shami'],
  ['mohamad shami', 'mohammed shami'],
  ['mohd shami', 'mohammed shami'],
  ['mohammad siraj', 'mohammed siraj'],
  ['mohd siraj', 'mohammed siraj'],
  ['devon convey', 'devon conway'],
  ['vaibhav suryavanshi', 'vaibhav sooryavanshi'],
  ['varun chakaravarthy', 'varun chakravarthy'],
  ['ravichandran ashwin', 'ravichandran ashwin'],
  ['r ashwin', 'ravichandran ashwin'],
  ['b sai sudharsan', 'sai sudharsan'],
  ['n tilak varma', 'tilak varma'],
  ['t natarajan', 't natarajan'],
]);

const NOISE_TOKENS = new Set([
  'rr',
  'rcb',
  'csk',
  'mi',
  'kkr',
  'srh',
  'dc',
  'pbks',
  'gt',
  'lsg',
  'ipl',
  'player',
  'players',
  'photo',
  'portrait',
  'avatar',
  'headshot',
  'profile',
  'official',
  'copy',
]);

const args = new Set(process.argv.slice(2));
const OVERWRITE = args.has('--overwrite') || args.has('--force');
const DRY_RUN = args.has('--dry-run');

function ensureDirs() {
  for (const dir of [RAW_DIR, DUPLICATES_DIR, UNMATCHED_DIR, PUBLIC_PLAYERS_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function getPlayerSlug(player) {
  if (player.slug && typeof player.slug === 'string') {
    return player.slug;
  }
  return player.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeText(input) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanFilenameToQuery(filename) {
  const ext = path.extname(filename);
  let stem = path.basename(filename, ext);

  // Strip common upload/CDN trailing hash suffix (e.g., _352fd009, -7b8e45aa)
  stem = stem.replace(/[_-]+[0-9a-f]{6,12}$/i, '');

  // Strip duplicate copy markers like __2__, _2_, (2), [2], - copy, _copy
  stem = stem
    .replace(/__+\d+_*$/g, ' ')
    .replace(/__\d+__/g, ' ')
    .replace(/\(\s*\d+\s*\)/g, ' ')
    .replace(/\[\s*\d+\s*\]/g, ' ')
    .replace(/[_-]+\d{1,2}$/g, '')
    .replace(/\bcopy\b/gi, ' ');

  // Replace separators with spaces
  const normalized = normalizeText(stem.replace(/[_.-]+/g, ' '));
  if (!normalized) return { query: '', isGeneric: true };

  // Check if raw stem is generic (e.g., "download", "download 4", "whatsapp image 2026 ...")
  const withoutNumbers = normalized.replace(/\b\d+\b/g, '').replace(/\s+/g, ' ').trim();
  if (!withoutNumbers || GENERIC_STEMS.has(withoutNumbers) || withoutNumbers.startsWith('whatsapp image')) {
    return { query: normalized, isGeneric: true };
  }

  // Strip trailing noise tokens (team names, "player", etc.)
  const tokens = normalized
    .split(' ')
    .filter((t) => t && !NOISE_TOKENS.has(t));

  if (tokens.length === 0) {
    return { query: normalized, isGeneric: true };
  }

  const query = tokens.join(' ');
  const queryNoNums = query.replace(/\b\d+\b/g, '').replace(/\s+/g, ' ').trim();
  if (!queryNoNums || GENERIC_STEMS.has(queryNoNums)) {
    return { query, isGeneric: true };
  }

  return { query, isGeneric: false };
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j++) {
      prev[j] = curr[j];
    }
  }
  return prev[b.length];
}

function stringSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const maxLen = Math.max(a.length, b.length);
  return 1 - levenshtein(a, b) / maxLen;
}

function buildRosterIndex(players) {
  const byNormalizedName = new Map();
  const bySlug = new Map();
  const tokenCounts = new Map();

  const indexed = players.map((player) => {
    const slug = getPlayerSlug(player);
    const normName = normalizeText(player.name);
    const tokens = normName.split(' ').filter(Boolean);
    const item = { player, slug, normName, tokens };

    byNormalizedName.set(normName, item);
    bySlug.set(slug, item);
    for (const tok of tokens) {
      tokenCounts.set(tok, (tokenCounts.get(tok) ?? 0) + 1);
    }
    return item;
  });

  // Add alias references
  for (const [alias, canonical] of PLAYER_ALIASES.entries()) {
    const target = byNormalizedName.get(canonical);
    if (target && !byNormalizedName.has(alias)) {
      byNormalizedName.set(alias, target);
    }
  }

  // Unique single-token lookup (e.g., "siraj" -> Mohammed Siraj)
  const byUniqueToken = new Map();
  for (const item of indexed) {
    for (const tok of item.tokens) {
      if (tok.length >= 4 && tokenCounts.get(tok) === 1 && !GENERIC_STEMS.has(tok)) {
        byUniqueToken.set(tok, item);
      }
    }
  }

  return { indexed, byNormalizedName, bySlug, byUniqueToken };
}

function matchPlayerByFilename(filename, rosterIndex) {
  const { query, isGeneric } = cleanFilenameToQuery(filename);
  if (!query || isGeneric) {
    return { matched: null, method: 'unmatched', confidence: 0, query };
  }

  // Stage 1A: Exact / Normalized / Alias match
  const exact = rosterIndex.byNormalizedName.get(query) ?? rosterIndex.bySlug.get(query.replace(/\s+/g, '_'));
  if (exact) {
    return { matched: exact, method: 'exact', confidence: 1.0, query };
  }

  // Stage 1B: Unique single-token match (e.g., "Siraj" -> "Mohammed Siraj")
  const queryTokens = query.split(' ').filter(Boolean);
  if (queryTokens.length === 1) {
    const unique = rosterIndex.byUniqueToken.get(queryTokens[0]);
    if (unique) {
      return { matched: unique, method: 'exact-token', confidence: 0.96, query };
    }
    // Try fuzzy match against unique tokens if 1 word (min length >= 5)
    if (queryTokens[0].length >= 5) {
      let bestSingle = null;
      let secondSingle = 0;
      for (const [tok, item] of rosterIndex.byUniqueToken.entries()) {
        const sim = stringSimilarity(queryTokens[0], tok);
        if (!bestSingle || sim > bestSingle.score) {
          secondSingle = bestSingle ? bestSingle.score : 0;
          bestSingle = { item, score: sim };
        } else if (sim > secondSingle) {
          secondSingle = sim;
        }
      }
      if (bestSingle && bestSingle.score >= 0.84 && bestSingle.score - secondSingle >= 0.08) {
        return { matched: bestSingle.item, method: 'fuzzy-token', confidence: bestSingle.score, query };
      }
    }
    return { matched: null, method: 'unmatched', confidence: 0, query };
  }

  // Stage 2: Multi-token fuzzy matching
  const scored = [];
  for (const item of rosterIndex.indexed) {
    const fullSim = stringSimilarity(query, item.normName);

    // Compute per-token best match (all query tokens vs player tokens)
    const tokenSims = queryTokens.map((qt) => {
      let bestTok = 0;
      for (const pt of item.tokens) {
        const s = qt.length === 1 && pt.startsWith(qt) ? 0.9 : stringSimilarity(qt, pt);
        if (s > bestTok) bestTok = s;
      }
      return bestTok;
    });

    const avgTokenSim = tokenSims.reduce((a, b) => a + b, 0) / tokenSims.length;
    const minTokenSim = Math.min(...tokenSims);

    // Penalize mismatched token count heavily when surname doesn't align
    const lenPenalty = Math.abs(queryTokens.length - item.tokens.length) * 0.08;
    const composite = fullSim * 0.45 + avgTokenSim * 0.55 - lenPenalty;

    if (minTokenSim >= 0.62 && composite >= 0.78) {
      scored.push({ item, score: composite, fullSim, avgTokenSim, minTokenSim });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  if (scored.length > 0) {
    const top = scored[0];
    const runnerUpScore = scored[1]?.score ?? 0;
    if (top.score >= 0.80 && (scored.length === 1 || top.score - runnerUpScore >= 0.06)) {
      return {
        matched: top.item,
        method: 'fuzzy',
        confidence: Number(top.score.toFixed(3)),
        query,
      };
    }
  }

  return { matched: null, method: 'unmatched', confidence: 0, query };
}

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.gif') return 'image/gif';
  if (ext === '.avif') return 'image/avif';
  return 'image/jpeg';
}

async function identifyWithGeminiVision(filePath, rosterIndex, aiClient) {
  if (!aiClient) return null;
  try {
    const bytes = fs.readFileSync(filePath);
    const base64 = bytes.toString('base64');
    const mimeType = getMimeType(filePath);
    const rosterNames = rosterIndex.indexed.map((x) => x.player.name);

    const prompt = [
      'Identify the cricket player shown in this portrait photo.',
      'Match ONLY if the person clearly corresponds to one player from the IPL roster list below.',
      'If unsure or the player is not in the list, return matchedPlayerName: null and confidence: 0.',
      `Roster names: ${rosterNames.join(', ')}`,
    ].join('\n');

    const interaction = await aiClient.interactions.create({
      model: 'gemini-4-hydrogen',
      input: [
        { type: 'text', text: prompt },
        { type: 'image', data: base64, mime_type: mimeType },
      ],
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            matchedPlayerName: { type: ['string', 'null'] },
            confidence: { type: 'number' },
          },
          required: ['matchedPlayerName', 'confidence'],
        },
      },
      store: false,
    });

    const rawText = interaction.output_text ?? '';
    if (!rawText) return null;
    const parsed = JSON.parse(rawText);
    if (!parsed?.matchedPlayerName || typeof parsed.confidence !== 'number' || parsed.confidence < 0.75) {
      return null;
    }

    const normGuess = normalizeText(parsed.matchedPlayerName);
    const matched = rosterIndex.byNormalizedName.get(normGuess);
    if (!matched) return null;
    return { matched, confidence: Number(parsed.confidence.toFixed(2)) };
  } catch (err) {
    console.warn(`  [AI Vision] Failed for ${path.basename(filePath)}: ${err.message}`);
    return null;
  }
}

function moveFileSafely(srcPath, destDir, filename, hash) {
  let destPath = path.join(destDir, filename);
  if (fs.existsSync(destPath)) {
    const ext = path.extname(filename);
    const base = path.basename(filename, ext);
    destPath = path.join(destDir, `${base}_${hash.slice(0, 8)}${ext}`);
  }
  if (!DRY_RUN) {
    fs.renameSync(srcPath, destPath);
  }
  return destPath;
}

function convertToOptimizedWebP(srcPath, destWebpPath) {
  if (DRY_RUN) return 0;
  const destDir = path.dirname(destWebpPath);
  if (!fs.existsSync(destDir)) {
    fs.mkdirSync(destDir, { recursive: true });
  }
  const tmpPath = `${destWebpPath}.tmp.webp`;
  execFileSync('convert', [
    srcPath,
    '-auto-orient',
    '-strip',
    '-background',
    'none',
    '-alpha',
    'set',
    '-resize',
    '400x400^',
    '-gravity',
    'North',
    '-extent',
    '400x400',
    '-quality',
    '82',
    tmpPath,
  ]);
  fs.renameSync(tmpPath, destWebpPath);
  return fs.statSync(destWebpPath).size;
}

function filenamePreferenceScore(filename) {
  const base = path.basename(filename, path.extname(filename)).replace(/[_-]+[0-9a-f]{6,12}$/i, '');
  let score = 0;
  if (/__\d+_*|\(\d+\)|\[\d+\]|\bcopy\b/i.test(base)) score += 100;
  if (base === base.toUpperCase()) score += 20;
  score += base.length * 0.01;
  return score;
}

function loadExistingManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    return { entries: {} };
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
    return {
      entries: parsed && typeof parsed.entries === 'object' && parsed.entries ? parsed.entries : {},
    };
  } catch {
    return { entries: {} };
  }
}

function writeManifestAndSyncRoster(players, entriesById) {
  const byPlayerId = {};
  const bySlug = {};
  const byName = {};
  const cleanEntries = {};

  for (const player of players) {
    const slug = getPlayerSlug(player);
    const webpAbs = path.join(PUBLIC_PLAYERS_DIR, slug, 'avatar.webp');
    const legacyPngAbs = path.join(PUBLIC_PLAYERS_DIR, `${slug}.png`);
    const webpPublic = `/players/${slug}/avatar.webp`;
    const legacyPublic = `/players/${slug}.png`;

    if (fs.existsSync(webpAbs)) {
      const existing = entriesById[player.id] ?? {};
      const bytes = existing.bytes ?? fs.statSync(webpAbs).size;
      byPlayerId[player.id] = webpPublic;
      bySlug[slug] = webpPublic;
      byName[player.name] = webpPublic;
      cleanEntries[player.id] = {
        playerId: player.id,
        name: player.name,
        slug,
        imageUrl: webpPublic,
        width: 400,
        height: 400,
        format: 'webp',
        bytes,
        sourceFilename: existing.sourceFilename ?? null,
        sourceHash: existing.sourceHash ?? null,
        matchMethod: existing.matchMethod ?? 'existing',
        processedAt: existing.processedAt ?? new Date().toISOString(),
      };
      player.imageUrl = webpPublic;
    } else if (fs.existsSync(legacyPngAbs)) {
      player.imageUrl = legacyPublic;
    } else {
      delete player.imageUrl;
    }
  }

  const manifest = {
    generatedAt: new Date().toISOString(),
    totalPlayers: players.length,
    matchedCount: Object.keys(byPlayerId).length,
    byPlayerId,
    bySlug,
    byName,
    entries: cleanEntries,
  };

  if (!DRY_RUN) {
    fs.writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    fs.writeFileSync(PLAYERS_JSON_PATH, `${JSON.stringify(players, null, 2)}\n`, 'utf8');
    const tsContent =
      `import type { Player } from "../../shared/types";\n\n` +
      `// Single source of truth generated from public/assets/aistudio/ipl_players_2018_2026-v5_04b55e42.csv\n` +
      `export const IPL_PLAYERS_DATA: Player[] = ${JSON.stringify(players, null, 2)};\n`;
    fs.writeFileSync(PLAYERS_TS_PATH, tsContent, 'utf8');
  }

  return manifest;
}

async function main() {
  ensureDirs();

  if (!fs.existsSync(PLAYERS_JSON_PATH)) {
    throw new Error(`Roster file not found: ${PLAYERS_JSON_PATH}`);
  }

  const players = JSON.parse(fs.readFileSync(PLAYERS_JSON_PATH, 'utf8'));
  const rosterIndex = buildRosterIndex(players);
  const existingManifest = loadExistingManifest();
  const entriesById = { ...existingManifest.entries };

  // Build lookup of known hashes and assigned players
  const knownSourceHashToId = new Map();
  const assignedPlayerIds = new Set();

  for (const player of players) {
    const slug = getPlayerSlug(player);
    const webpAbs = path.join(PUBLIC_PLAYERS_DIR, slug, 'avatar.webp');
    if (fs.existsSync(webpAbs)) {
      assignedPlayerIds.add(player.id);
      const entry = entriesById[player.id];
      if (entry?.sourceHash) {
        knownSourceHashToId.set(entry.sourceHash, {
          playerId: player.id,
          sourceFilename: entry.sourceFilename,
        });
      }
    }
  }

  const rawEntries = fs
    .readdirSync(RAW_DIR, { withFileTypes: true })
    .filter((d) => {
      if (!d.isFile()) return false;
      if (d.name.startsWith('.')) return false;
      return IMAGE_EXTENSIONS.has(path.extname(d.name).toLowerCase());
    })
    .map((d) => d.name)
    .sort((a, b) => {
      const diff = filenamePreferenceScore(a) - filenamePreferenceScore(b);
      return diff !== 0 ? diff : a.localeCompare(b);
    });

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const aiClient = apiKey
    ? new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      })
    : null;

  const report = {
    matched: [],
    skipped: [],
    duplicates: [],
    unmatched: [],
  };

  const batchSeenHashes = new Map();

  for (const filename of rawEntries) {
    const srcPath = path.join(RAW_DIR, filename);
    const hash = sha256File(srcPath);

    // 1. Check idempotency: same primary source file & hash already processed
    const knownByHash = knownSourceHashToId.get(hash);
    if (knownByHash && !OVERWRITE) {
      if (knownByHash.sourceFilename === filename) {
        report.skipped.push({ filename, playerId: knownByHash.playerId, reason: 'already processed (unchanged)' });
      } else {
        moveFileSafely(srcPath, DUPLICATES_DIR, filename, hash);
        report.duplicates.push({
          filename,
          reason: `identical file hash to ${knownByHash.sourceFilename ?? knownByHash.playerId}`,
        });
      }
      continue;
    }

    // 2. Check duplicate hash within current scan batch
    if (batchSeenHashes.has(hash)) {
      const firstFile = batchSeenHashes.get(hash);
      moveFileSafely(srcPath, DUPLICATES_DIR, filename, hash);
      report.duplicates.push({ filename, reason: `duplicate content of ${firstFile}` });
      continue;
    }
    batchSeenHashes.set(hash, filename);

    // 3. Match to roster (Stage 1 Exact/Alias/UniqueToken -> Stage 2 Fuzzy -> Stage 3 AI Vision)
    let matchResult = matchPlayerByFilename(filename, rosterIndex);
    if (!matchResult.matched && aiClient) {
      const vision = await identifyWithGeminiVision(srcPath, rosterIndex, aiClient);
      if (vision) {
        matchResult = {
          matched: vision.matched,
          method: 'ai-vision',
          confidence: vision.confidence,
          query: matchResult.query,
        };
      }
    }

    if (!matchResult.matched) {
      moveFileSafely(srcPath, UNMATCHED_DIR, filename, hash);
      report.unmatched.push({ filename, query: matchResult.query });
      continue;
    }

    const { player, slug } = matchResult.matched;

    // 4. Deduplicate if player already has an avatar (unless --overwrite)
    if (assignedPlayerIds.has(player.id) && !OVERWRITE) {
      const primarySource = entriesById[player.id]?.sourceFilename ?? `public/players/${slug}/avatar.webp`;
      moveFileSafely(srcPath, DUPLICATES_DIR, filename, hash);
      report.duplicates.push({
        filename,
        reason: `duplicate player image for ${player.name} (already using ${primarySource})`,
      });
      continue;
    }

    // 5. Convert & optimize -> public/players/<slug>/avatar.webp
    const destWebp = path.join(PUBLIC_PLAYERS_DIR, slug, 'avatar.webp');
    const bytes = convertToOptimizedWebP(srcPath, destWebp);
    assignedPlayerIds.add(player.id);
    knownSourceHashToId.set(hash, { playerId: player.id, sourceFilename: filename });

    entriesById[player.id] = {
      playerId: player.id,
      name: player.name,
      slug,
      imageUrl: `/players/${slug}/avatar.webp`,
      width: 400,
      height: 400,
      format: 'webp',
      bytes,
      sourceFilename: filename,
      sourceHash: hash,
      matchMethod: matchResult.method,
      confidence: matchResult.confidence,
      processedAt: new Date().toISOString(),
    };

    report.matched.push({
      filename,
      player: player.name,
      slug,
      method: matchResult.method,
      confidence: matchResult.confidence,
      bytes,
    });
  }

  const manifest = writeManifestAndSyncRoster(players, entriesById);

  console.log('\n================ PLAYER IMAGE PIPELINE REPORT ================');
  console.log(`Scanned raw_images/:      ${rawEntries.length} file(s)`);
  console.log(`Matched & optimized:      ${report.matched.length}`);
  console.log(`Skipped (idempotent):     ${report.skipped.length}`);
  console.log(`Duplicates -> _duplicates/: ${report.duplicates.length}`);
  console.log(`Unmatched  -> _unmatched/:  ${report.unmatched.length}`);
  console.log(`AI Vision fallback:       ${aiClient ? 'enabled (Gemini)' : 'skipped (GEMINI_API_KEY not set)'}`);
  console.log(`Total WebP avatars live:  ${manifest.matchedCount} / ${manifest.totalPlayers} players`);
  console.log('==============================================================\n');

  if (report.matched.length > 0) {
    console.log('Matched:');
    for (const item of report.matched) {
      const kb = (item.bytes / 1024).toFixed(1);
      console.log(
        `  + ${item.filename} -> ${item.player} (/players/${item.slug}/avatar.webp, ${kb} KB, ${item.method})`,
      );
    }
    console.log('');
  }

  if (report.duplicates.length > 0) {
    console.log('Duplicates moved to raw_images/_duplicates/:');
    for (const item of report.duplicates) {
      console.log(`  ~ ${item.filename} (${item.reason})`);
    }
    console.log('');
  }

  if (report.unmatched.length > 0) {
    console.log('Unmatched moved to raw_images/_unmatched/:');
    for (const item of report.unmatched) {
      console.log(`  ? ${item.filename} (parsed query: "${item.query}")`);
    }
    console.log('');
  }
}

main().catch((err) => {
  console.error('Pipeline failed:', err);
  process.exit(1);
});
