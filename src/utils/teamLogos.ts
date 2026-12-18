export const TEAM_LOGO_MAP: Record<string, string> = {
  CSK: '/team-logos/csk.webp',
  MI: '/team-logos/mi.webp',
  RCB: '/team-logos/rcb.webp',
  KKR: '/team-logos/kkr.webp',
  SRH: '/team-logos/srh.webp',
  RR: '/team-logos/rr.webp',
  DC: '/team-logos/dc.webp',
  PBKS: '/team-logos/pbks.webp',
  GT: '/team-logos/gt.webp',
  LSG: '/team-logos/lsg.webp',
};

export const TEAM_LOGO_URLS: readonly string[] = Object.values(TEAM_LOGO_MAP);

export function getTeamLogoUrl(code: string): string | undefined {
  return TEAM_LOGO_MAP[code.trim().toUpperCase()];
}

const preloadedImages = new Map<string, HTMLImageElement>();
let preloadPromise: Promise<void> | null = null;

/**
 * Preloads and decodes all 10 IPL franchise logos once during app initialization.
 * Retaining the Image instances in memory prevents duplicate network requests
 * and re-decoding delays when switching between HomeScreen, RoomLobby,
 * AuctionArena, and ResultsDashboard.
 */
export function preloadTeamLogos(): Promise<void> {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve();
  }
  if (preloadPromise) {
    return preloadPromise;
  }

  preloadPromise = Promise.all(
    TEAM_LOGO_URLS.map(
      (url) =>
        new Promise<void>((resolve) => {
          if (preloadedImages.has(url)) {
            resolve();
            return;
          }

          const img = new Image();
          img.decoding = 'async';
          preloadedImages.set(url, img);

          const finish = () => {
            if (typeof img.decode === 'function') {
              img
                .decode()
                .catch(() => {})
                .finally(resolve);
            } else {
              resolve();
            }
          };

          img.onload = finish;
          img.onerror = () => resolve();
          img.src = url;

          if (img.complete && img.naturalWidth > 0) {
            finish();
          }
        }),
    ),
  ).then(() => undefined);

  return preloadPromise;
}
