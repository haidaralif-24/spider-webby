export const playerCookieName = "spiderweb-player-session";

export function hasPlayerCookie(cookies: { name: string }[]) {
  return cookies.some(({ name }) => name === playerCookieName || name.startsWith(`${playerCookieName}.`));
}
