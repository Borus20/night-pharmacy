/**
 * Official addresses of the game. Fill these in after publishing.
 *
 * If the game is served from any other host (a re-upload, a clone site), it shows a permanent
 * "Unofficial copy, play the original" banner linking to PLAY_URL and refuses to talk to the
 * world leaderboard, so copies can't pollute or piggyback on it.
 */
export const REPO_URL = ''; // e.g. https://github.com/<user>/night-pharmacy
export const PLAY_URL = ''; // e.g. https://<user>.github.io/night-pharmacy/

/** Hosts where the game is official. Local development hosts are always allowed. */
export const OFFICIAL_HOSTS: string[] = [
  // '<user>.github.io',
  // 'html-classic.itch.zone', // itch.io embeds
];

export function isOfficialHost(host = location.hostname): boolean {
  if (!OFFICIAL_HOSTS.length) return true; // not configured yet: don't nag
  if (host === 'localhost' || host === '127.0.0.1' || host === '' || host.endsWith('.localhost')) return true;
  return OFFICIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
}
