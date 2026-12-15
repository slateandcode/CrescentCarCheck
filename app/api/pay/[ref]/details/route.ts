import { NextResponse } from 'next/server'
import { getPayLink, isPayRef, submitPayDetails } from '@/lib/pay-link'
import { mapsLinkIn } from '@/lib/maps-link'
import { pinFromLink } from '@/lib/maps-pin'
import { clientIp, rateLimitOk } from '@/lib/rate-limit'

/**
 * After paying: the exact location (a Google Maps link) and the seller /
 * showroom number. The page asks only for what staff didn't already have, so
 * anything missing from the request is filled from the booking.
 */
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const asText = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')
const asCoord = (v: unknown, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max ? v : null)

export async function POST(req: Request, { params }: { params: Promise<{ ref: string }> }) {
  const { ref } = await params
  if (!isPayRef(ref)) return NextResponse.json({ ok: false, error: 'Booking not found.' }, { status: 404 })
  if (!(await rateLimitOk(`pay-details:${clientIp(req)}`, 10, 60))) {
    return NextResponse.json({ ok: false, error: 'Too many attempts — please wait a minute.' }, { status: 429 })
  }
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>
  const typedPhone = asText(body.sellerPhone, 40)
  const typedLink = asText(body.locationUrl, 700)
  // A page left open since before the map was removed still sends its pin.
  const lat = asCoord(body.lat, 90)
  const lng = asCoord(body.lng, 180)
  const mapsLink = mapsLinkIn(typedLink)
  if (typedPhone && typedPhone.replace(/\D/g, '').length < 7) return NextResponse.json({ ok: false, error: 'Check the seller’s number — it looks too short.' }, { status: 422 })
  if (typedLink && !mapsLink) return NextResponse.json({ ok: false, error: 'That isn’t a Google Maps link. In Google Maps tap Share, then Copy link.' }, { status: 422 })

  const link = await getPayLink(ref).catch(() => null)
  if (!link || !link.paid_at) return NextResponse.json({ ok: false, error: 'Pay first, then share the details.' }, { status: 409 })
  const sellerPhone = typedPhone || link.seller_phone || ''
  const locationUrl = mapsLink ?? link.location_url ?? ''
  if (!sellerPhone) return NextResponse.json({ ok: false, error: 'Enter the seller’s or showroom’s phone number.' }, { status: 422 })
  if (!locationUrl && (lat === null || lng === null)) return NextResponse.json({ ok: false, error: 'Paste the Google Maps link of where the car is.' }, { status: 422 })

  const pin = mapsLink ? await pinFromLink(mapsLink).catch(() => null) : null
  const r = await submitPayDetails(ref, { sellerPhone, locationUrl, lat: pin?.lat ?? lat, lng: pin?.lng ?? lng, address: asText(body.address, 300) })
  if (r === 'invalid') return NextResponse.json({ ok: false, error: 'Please fill in both details.' }, { status: 422 })
  if (r === 'error') return NextResponse.json({ ok: false, error: 'Could not save the details. Please try again.' }, { status: 500 })
  return NextResponse.json({ ok: true })
}
