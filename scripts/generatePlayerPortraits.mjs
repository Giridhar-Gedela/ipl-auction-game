import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

const PLAYERS_JSON = path.resolve(process.cwd(), 'src/data/players.json');
const OUT_DIR = path.resolve(process.cwd(), 'public/players');
const MANIFEST_TS = path.resolve(process.cwd(), 'src/utils/playerImages.ts');
const FONT_PATH = '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf';

const SET_TARGETS = new Set(['M1', 'BA1', 'AL1', 'WK1']);

const ROLE_ACCENT = {
  Batter: '#D4AF37',
  'All-Rounder': '#34D399',
  Wicketkeeper: '#F59E0B',
  Bowler: '#94A3B8',
};

const COUNTRY_TINT = {
  India: '#1D4ED8',
  Australia: '#CA8A04',
  England: '#DC2626',
  'South Africa': '#15803D',
  'West Indies': '#7F1D1D',
  'New Zealand': '#3F3F46',
  Afghanistan: '#0369A1',
  'Sri Lanka': '#1E3A8A',
  Bangladesh: '#047857',
  Nepal: '#B91C1C',
};

function getInitials(name) {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

async function renderPortrait(player, outFile) {
  const accent = player.setCode === 'M1' ? '#E2C15A' : ROLE_ACCENT[player.role] || '#D4AF37';
  const jerseyColor = COUNTRY_TINT[player.country] || '#27272A';
  const initials = getInitials(player.name);
  const tag = `${player.setCode} · ${player.country.slice(0, 3).toUpperCase()}`;

  const args = [
    '-size',
    '192x192',
    'xc:#111115',
    // Subtle dark stadium frame & rim accent
    '-fill',
    '#16161B',
    '-stroke',
    accent,
    '-strokewidth',
    '3',
    '-draw',
    'roundrectangle 3,3 188,188 18,18',
    // Backdrop crest circle
    '-stroke',
    'none',
    '-fill',
    '#1D1D24',
    '-draw',
    'circle 96,80 96,24',
    // Athletic jersey shoulders
    '-fill',
    jerseyColor,
    '-draw',
    'ellipse 96,172 62,56 180,360',
    // Jersey collar highlight
    '-fill',
    accent,
    '-draw',
    'polygon 76,118 96,136 116,118 110,114 96,127 82,114',
    // Head / Portrait silhouette badge
    '-fill',
    '#23232C',
    '-stroke',
    accent,
    '-strokewidth',
    '2.5',
    '-draw',
    'circle 96,74 96,38',
    // Crisp player initials
    '-stroke',
    'none',
    '-fill',
    '#F4F4F5',
    '-font',
    FONT_PATH,
    '-pointsize',
    '28',
    '-gravity',
    'Center',
    '-annotate',
    '+0-20',
    initials,
    // Bottom footer strip
    '-fill',
    '#09090B',
    '-draw',
    'roundrectangle 28,150 164,178 8,8',
    '-fill',
    accent,
    '-pointsize',
    '13',
    '-gravity',
    'Center',
    '-annotate',
    '+0+68',
    tag,
    outFile,
  ];

  await execFileAsync('convert', args);
}

async function main() {
  const players = JSON.parse(fs.readFileSync(PLAYERS_JSON, 'utf8'));
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const targets = players.filter(
    (p) => SET_TARGETS.has(p.setCode) || (p.fanPulse && p.fanPulse >= 90),
  );

  // Batch render in chunks of 12 for speed
  const manifest = {};
  for (let i = 0; i < targets.length; i += 12) {
    const chunk = targets.slice(i, i + 12);
    await Promise.all(
      chunk.map(async (p) => {
        const filename = `${p.slug}.png`;
        const outFile = path.join(OUT_DIR, filename);
        await renderPortrait(p, outFile);
        manifest[p.id] = `/players/${filename}`;
      }),
    );
  }

  // Also inject imageUrl into players.json and playersData.ts for manifest players
  const updatedPlayers = players.map((p) =>
    manifest[p.id] ? { ...p, imageUrl: manifest[p.id] } : p,
  );
  fs.writeFileSync(PLAYERS_JSON, JSON.stringify(updatedPlayers, null, 2), 'utf8');
  const PLAYERS_TS = path.resolve(process.cwd(), 'src/data/playersData.ts');
  fs.writeFileSync(
    PLAYERS_TS,
    `import type { Player } from '../../shared/types';\n\n// Single source of truth generated from public/assets/aistudio/ipl_players_2018_2026-v5_04b55e42.csv\nexport const IPL_PLAYERS_DATA: Player[] = ${JSON.stringify(updatedPlayers, null, 2)} as Player[];\n`,
    'utf8',
  );

  const manifestTs = `import type { Player } from '../../shared/types';

// Local pre-generated stadium portrait assets for Sets 1-4 and marquee stars
export const PLAYER_IMAGE_MAP: Record<string, string> = ${JSON.stringify(manifest, null, 2)};

const preloadedImages = new Set<string>();

export function getPlayerImageUrl(player: Pick<Player, 'id' | 'imageUrl'>): string | null {
  if (player.imageUrl && (player.imageUrl.startsWith('/players/') || /^https?:\\/\\//i.test(player.imageUrl))) {
    return player.imageUrl;
  }
  return PLAYER_IMAGE_MAP[player.id] ?? null;
}

export function preloadPlayerImages(players: Pick<Player, 'id' | 'imageUrl'>[]): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  for (const p of players) {
    const url = getPlayerImageUrl(p);
    if (!url || preloadedImages.has(url)) continue;
    preloadedImages.add(url);

    // Inject <link rel="preload" as="image"> for browser priority
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = url;
    document.head.appendChild(link);

    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}

export function preloadActiveSetImages(
  allPlayers: Player[],
  currentIndex: number,
  lookahead = 12,
): void {
  if (!allPlayers.length) return;
  const currentSet = allPlayers[currentIndex]?.setCode;
  const slice = allPlayers.slice(Math.max(0, currentIndex), currentIndex + lookahead);
  const sameSet = currentSet ? allPlayers.filter((p) => p.setCode === currentSet).slice(0, 24) : [];
  preloadPlayerImages([...slice, ...sameSet]);
}
`;

  fs.writeFileSync(MANIFEST_TS, manifestTs, 'utf8');
  console.log(`Generated ${targets.length} local player portraits in /public/players/ and wrote src/utils/playerImages.ts`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
