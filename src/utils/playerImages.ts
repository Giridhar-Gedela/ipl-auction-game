import type { Player } from '../../shared/types';
import playerImagesManifest from '../data/playerImages.json';

interface PlayerImagesManifest {
  byPlayerId: Record<string, string>;
  bySlug: Record<string, string>;
  byName: Record<string, string>;
}

const manifest = playerImagesManifest as PlayerImagesManifest;

// Legacy generated stadium portrait fallback assets for Sets 1-4 and marquee stars
export const PLAYER_IMAGE_MAP: Record<string, string> = {
  "ipl_196_chris_gayle": "/players/chris_gayle.png",
  "ipl_190_ab_de_villiers": "/players/ab_de_villiers.png",
  "ipl_137_rashid_khan": "/players/rashid_khan.png",
  "ipl_089_jos_buttler": "/players/jos_buttler.png",
  "ipl_118_andre_russell": "/players/andre_russell.png",
  "ipl_197_kieron_pollard": "/players/kieron_pollard.png",
  "ipl_117_nicholas_poora": "/players/nicholas_pooran.png",
  "ipl_110_quinton_de_koc": "/players/quinton_de_kock.png",
  "ipl_119_sunil_narine": "/players/sunil_narine.png",
  "ipl_002_rohit_sharma": "/players/rohit_sharma.png",
  "ipl_001_virat_kohli": "/players/virat_kohli.png",
  "ipl_078_david_warner": "/players/david_warner.png",
  "ipl_181_aaron_finch": "/players/aaron_finch.png",
  "ipl_004_jasprit_bumrah": "/players/jasprit_bumrah.png",
  "ipl_191_imran_tahir": "/players/imran_tahir.png",
  "ipl_215_lasith_malinga": "/players/lasith_malinga.png",
  "ipl_149_shakib_al_hasa": "/players/shakib_al_hasan.png",
  "ipl_107_david_miller": "/players/david_miller.png",
  "ipl_109_faf_du_plessis": "/players/faf_du_plessis.png",
  "ipl_007_suryakumar_yad": "/players/suryakumar_yadav.png",
  "ipl_082_tim_david": "/players/tim_david.png",
  "ipl_065_shikhar_dhawan": "/players/shikhar_dhawan.png",
  "ipl_010_shreyas_iyer": "/players/shreyas_iyer.png",
  "ipl_130_kane_williamso": "/players/kane_williamson.png",
  "ipl_111_aiden_markram": "/players/aiden_markram.png",
  "ipl_151_gautam_gambhir": "/players/gautam_gambhir.png",
  "ipl_014_ruturaj_gaikwa": "/players/ruturaj_gaikwad.png",
  "ipl_155_ambati_rayudu": "/players/ambati_rayudu.png",
  "ipl_072_travis_head": "/players/travis_head.png",
  "ipl_011_shubman_gill": "/players/shubman_gill.png",
  "ipl_156_murali_vijay": "/players/murali_vijay.png",
  "ipl_013_yashasvi_jaisw": "/players/yashasvi_jaiswal.png",
  "ipl_120_shimron_hetmye": "/players/shimron_hetmyer.png",
  "ipl_095_harry_brook": "/players/harry_brook.png",
  "ipl_015_rinku_singh": "/players/rinku_singh.png",
  "ipl_016_tilak_varma": "/players/tilak_varma.png",
  "ipl_080_jake_fraser_mc": "/players/jake_fraser_mcgurk.png",
  "ipl_100_ben_duckett": "/players/ben_duckett.png",
  "ipl_039_rajat_patidar": "/players/rajat_patidar.png",
  "ipl_283_rassie_van_der": "/players/rassie_van_der_dussen.png",
  "ipl_075_glenn_maxwell": "/players/glenn_maxwell.png",
  "ipl_198_dwayne_bravo": "/players/dwayne_bravo.png",
  "ipl_179_shane_watson": "/players/shane_watson.png",
  "ipl_097_moeen_ali": "/players/moeen_ali.png",
  "ipl_153_suresh_raina": "/players/suresh_raina.png",
  "ipl_006_ravindra_jadej": "/players/ravindra_jadeja.png",
  "ipl_005_hardik_pandya": "/players/hardik_pandya.png",
  "ipl_144_wanindu_hasara": "/players/wanindu_hasaranga.png",
  "ipl_023_ravichandran_a": "/players/ravichandran_ashwin.png",
  "ipl_017_axar_patel": "/players/axar_patel.png",
  "ipl_091_liam_livingsto": "/players/liam_livingstone.png",
  "ipl_077_marcus_stoinis": "/players/marcus_stoinis.png",
  "ipl_094_sam_curran": "/players/sam_curran.png",
  "ipl_134_glenn_phillips": "/players/glenn_phillips.png",
  "ipl_193_chris_morris": "/players/chris_morris.png",
  "ipl_047_washington_sun": "/players/washington_sundar.png",
  "ipl_132_mitchell_santn": "/players/mitchell_santner.png",
  "ipl_098_will_jacks": "/players/will_jacks.png",
  "ipl_045_shardul_thakur": "/players/shardul_thakur.png",
  "ipl_152_yuvraj_singh": "/players/yuvraj_singh.png",
  "ipl_288_jason_holder": "/players/jason_holder.png",
  "ipl_164_kedar_jadhav": "/players/kedar_jadhav.png",
  "ipl_027_krunal_pandya": "/players/krunal_pandya.png",
  "ipl_210_corey_anderson": "/players/corey_anderson.png",
  "ipl_209_brendon_mccull": "/players/brendon_mccullum.png",
  "ipl_009_kl_rahul": "/players/kl_rahul.png",
  "ipl_003_ms_dhoni": "/players/ms_dhoni.png",
  "ipl_157_robin_uthappa": "/players/robin_uthappa.png",
  "ipl_066_dinesh_karthik": "/players/dinesh_karthik.png",
  "ipl_012_sanju_samson": "/players/sanju_samson.png",
  "ipl_104_heinrich_klaas": "/players/heinrich_klaasen.png",
  "ipl_093_phil_salt": "/players/phil_salt.png",
  "ipl_037_dhruv_jurel": "/players/dhruv_jurel.png",
  "ipl_025_ishan_kishan": "/players/ishan_kishan.png",
  "ipl_008_rishabh_pant": "/players/rishabh_pant.png",
  "ipl_128_devon_conway": "/players/devon_conway.png",
  "ipl_096_jonny_bairstow": "/players/jonny_bairstow.png",
  "ipl_105_tristan_stubbs": "/players/tristan_stubbs.png",
  "ipl_139_rahmanullah_gu": "/players/rahmanullah_gurbaz.png",
  "ipl_269_josh_inglis": "/players/josh_inglis.png",
  "ipl_284_ryan_rickelton": "/players/ryan_rickelton.png",
  "ipl_024_bhuvneshwar_ku": "/players/bhuvneshwar_kumar.png",
  "ipl_207_sam_billings": "/players/sam_billings.png"
};

const preloadedUrls = new Set<string>();
const preloadLinksInjected = new Set<string>();
const decodedUrls = new Set<string>();
const MAX_PRELOAD_LINK_TAGS = 24;

export function getPlayerImageUrl(
  player: Pick<Player, 'id' | 'imageUrl'> & { slug?: string; name?: string },
): string | null {
  // 1. Prefer processed 400x400 WebP avatars from generated manifest
  const manifestUrl =
    manifest.byPlayerId?.[player.id] ||
    (player.slug ? manifest.bySlug?.[player.slug] : undefined) ||
    (player.name ? manifest.byName?.[player.name] : undefined);

  if (manifestUrl) {
    return manifestUrl;
  }

  // 2. Fall back to explicit player.imageUrl (local /players/ or https)
  if (
    player.imageUrl &&
    (player.imageUrl.startsWith('/players/') || /^https?:\/\//i.test(player.imageUrl))
  ) {
    return player.imageUrl;
  }

  // 3. Fall back to legacy static map (or null -> SVG silhouette placeholder)
  return PLAYER_IMAGE_MAP[player.id] ?? null;
}

export function isImageDecoded(url: string | null | undefined): boolean {
  return Boolean(url && decodedUrls.has(url));
}

export function markImageDecoded(url: string): void {
  if (url) decodedUrls.add(url);
}

export function preloadImageUrl(url: string, highPriority = false): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !url) return;

  if (
    highPriority &&
    !preloadLinksInjected.has(url) &&
    preloadLinksInjected.size < MAX_PRELOAD_LINK_TAGS
  ) {
    preloadLinksInjected.add(url);
    const link = document.createElement('link');
    link.rel = 'preload';
    link.as = 'image';
    link.href = url;
    link.setAttribute('fetchpriority', 'high');
    document.head.appendChild(link);
  }

  if (preloadedUrls.has(url)) return;
  preloadedUrls.add(url);

  const img = new Image();
  img.decoding = 'async';
  if ('fetchPriority' in img) {
    (img as HTMLImageElement & { fetchPriority: string }).fetchPriority = highPriority
      ? 'high'
      : 'low';
  }
  img.onload = () => {
    if (typeof img.decode === 'function') {
      img
        .decode()
        .then(() => decodedUrls.add(url))
        .catch(() => decodedUrls.add(url));
    } else {
      decodedUrls.add(url);
    }
  };
  img.src = url;
  if (img.complete && img.naturalWidth > 0) {
    decodedUrls.add(url);
  }
}

export function preloadPlayerImages(
  players: Array<Pick<Player, 'id' | 'imageUrl'> & { slug?: string; name?: string }>,
  highPriorityCount = 6,
): void {
  if (typeof window === 'undefined') return;
  players.forEach((p, idx) => {
    const url = getPlayerImageUrl(p);
    if (url) {
      preloadImageUrl(url, idx < highPriorityCount);
    }
  });
}

export function preloadActiveSetImages(
  allPlayers: Player[],
  currentIndex: number,
  lookahead = 12,
): void {
  if (!allPlayers.length) return;
  const currentSet = allPlayers[currentIndex]?.setCode;
  const slice = allPlayers.slice(Math.max(0, currentIndex), currentIndex + lookahead);
  const sameSet = currentSet
    ? allPlayers.filter((p) => p.setCode === currentSet).slice(0, 24)
    : [];
  preloadPlayerImages([...slice, ...sameSet], 6);
}
