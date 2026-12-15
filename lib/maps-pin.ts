/**
 * The exact point a pasted Google Maps link names (server-only), so the team's
 * schedule plans drives from the real spot. Follows the share link's redirect
 * only — never Google's pages. Null when the link names a place without
 * coordinates; the link itself still opens the right spot. Mirrors
 * lib/place-ai.ts in the Crescent Car Reports app.
 */
const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl'])

const inUae = (lat: number, lng: number) => lat > 22.4 && lat < 26.5 && lng > 51 && lng < 56.7

export function coordsIn(url: string): { lat: number; lng: number } | null {
  let s = url
  try {
    s = decodeURIComponent(url)
  } catch {
    // keep the raw text
  }
  s = s.replace(/\+/g, ' ')
  const patterns = [
    /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/, // the place's own pin
    /[?&](?:q|query|ll|destination|daddr|center)=(?:loc:)?\s*(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/,
    /@(-?\d{1,2}\.\d+),(-?\d{1,3}\.\d+)/, // the map's centre
    /\/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/, // /maps/search/25.11, 55.19
  ]
  for (const re of patterns) {
    const m = s.match(re)
    if (!m) continue
    const lat = Number(m[1])
    const lng = Number(m[2])
    if (inUae(lat, lng)) return { lat, lng }
  }
  return null
}

export async function pinFromLink(link: string): Promise<{ lat: number; lng: number } | null> {
  let current = link
  for (let hop = 0; hop < 3; hop++) {
    const u = new URL(current)
    if (!SHORT_HOSTS.has(u.hostname)) break
    const res = await fetch(u, { redirect: 'manual', signal: AbortSignal.timeout(4000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; CrescentCarCheck/1.0)' } })
    res.body?.cancel().catch(() => {})
    const to = res.headers.get('location')
    if (!to) return null
    current = new URL(to, u).toString()
  }
  return coordsIn(current)
}
