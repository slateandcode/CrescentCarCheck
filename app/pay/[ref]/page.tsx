import { formatCurrency } from '@/lib/utils'
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { getPayAlternatives, getPayLink, isPayRef, type PayLink } from '@/lib/pay-link'
import { PayPanel } from '@/components/pay/PayPanel'

export const metadata: Metadata = {
  title: 'Your Booking',
  description: 'Pay for your Crescent Car Check inspection and share the car’s exact location.',
  robots: { index: false, follow: false },
}
export const dynamic = 'force-dynamic'

/** "Sat 10 Oct · 2:00 PM" (Dubai calendar date + quarter-hour time). */
function whenLabel(date: string, slot: string): string {
  const [h, m] = slot.split(':').map(Number)
  const h12 = h % 12 === 0 ? 12 : h % 12
  const day = new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' })
  // Non-breaking spaces: on a narrow phone the line breaks between the date and the time, never inside them.
  return `${day.replace(/ /g, '\u00a0')} · ${h12}:${String(m).padStart(2, '0')}\u00a0${h < 12 ? 'AM' : 'PM'}`
}

/** Small line above the title · title · what to do. */
const HEADLINES: Record<PayLink['state'], [string, string, string]> = {
  not_found: ['Booking', 'Booking not found', ''],
  cancelled: ['Booking cancelled', 'This booking was cancelled', 'Message us on WhatsApp and we’ll find you a new time.'],
  offline: ['Your booking', 'Your inspection is booked', 'Nothing to pay online for this booking.'],
  hold_active: ['Secure checkout', 'Complete payment', 'Your time is reserved — pay now to lock it in.'],
  available_unreserved: ['Secure checkout', 'Complete payment', 'Your time is still free — pay now to lock it in.'],
  time_taken: ['Choose a new time', 'Pick a new time', 'Your original time was taken before payment. Nothing is charged until you pay.'],
  details_needed: ['Payment received', 'One last step', 'Tell us exactly where the car is and who to call on the day.'],
  balance_due: ['Deposit paid · you’re booked', 'Pay the balance', 'Pay the rest after the inspection, on this same page.'],
  done: ['Booking confirmed', 'You’re all set', 'We’ll confirm the inspector’s arrival time on WhatsApp.'],
}

/**
 * The customer's booking link (crescentcarcheck.com/pay/CCB-…), sent by staff
 * from the admin app. One link does everything: pay (or pay the deposit), pick
 * another time if the original was taken, then share the Google Maps link and
 * the seller's number unless staff already had them (then they show here) — and later the balance on a deposit booking (v432 / v449).
 */
export default async function PayPage({ params, searchParams }: { params: Promise<{ ref: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const [{ ref }, sp] = await Promise.all([params, searchParams])
  if (!isPayRef(ref)) notFound()
  const link = await getPayLink(ref).catch(() => null)
  if (!link) notFound()
  const alternatives = link.state === 'time_taken' ? await getPayAlternatives(ref, 3) : []
  const [kicker, title, headline] = HEADLINES[link.state]
  // After paying, only what staff didn't already have is asked.
  const sub = link.state !== 'details_needed' ? headline : link.location_url && !link.seller_phone ? 'Tell us who to call on the day.' : link.seller_phone && !link.location_url ? 'Tell us exactly where the car is.' : headline

  const moved = link.original_slot_time && link.original_inspection_date && (link.original_slot_time !== link.slot_time || link.original_inspection_date !== link.inspection_date)
  const spot = link.state !== 'cancelled' ? link.location_url : null
  const seller = link.state !== 'cancelled' ? link.seller_phone : null

  // When the customer has something to fill in or choose, that comes before the summary.
  const actFirst = link.state === 'details_needed' || link.state === 'time_taken'
  const panel = <PayPanel link={link} alternatives={alternatives.map((a) => ({ ...a, label: whenLabel(a.inspection_date, a.slot_time) }))} justPaid={sp.paid === '1'} />

  return (
    <section className="pay">
      <div className="pay__card">
        <header className="pay__head">
          <p className="pay__kicker">{kicker}</p>
          <h1 className="pay__title">{title}</h1>
          {sub && <p className="pay__sub">{sub}</p>}
        </header>
        <div className="pay__body">
          {actFirst && panel}
          <dl className="pay-tiles">
            <Tile k="Package" v={link.package_name} />
            <Tile k="Total" v={formatCurrency(link.total_aed)} />
            <Tile k="Car" v={link.vehicle} />
            <Tile
              k="Appointment"
              v={
                <>
                  {whenLabel(link.inspection_date, link.slot_time)}
                  {moved && (
                    <small>
                      was <s>{whenLabel(link.original_inspection_date!, link.original_slot_time!)}</s>
                    </small>
                  )}
                </>
              }
            />
            {/* With the exact spot known the area is left out: it can be a guess from the pin (Ronit, 2026-12-15). */}
            {!spot && <Tile k="Area" v={link.area.toLowerCase() === link.emirate.toLowerCase() ? link.emirate : `${link.area}, ${link.emirate}`} />}
            <Tile k="Reference" v={link.id} wide={Boolean(spot) && !seller} />
            {seller && <Tile k="Seller’s number" v={seller} wide={!spot} />}
            {spot && (
              <Tile
                k="Exact location"
                wide
                v={
                  <a href={spot} target="_blank" rel="noreferrer">
                    Open in Maps
                    {/* The link itself, so the customer sees it is the one they sent. */}
                    <small className="pay-tile__link">{spot.replace(/^https:\/\/(www\.)?/, '')}</small>
                  </a>
                }
              />
            )}
            {link.deposit_aed != null && (
              <>
                <Tile k="Deposit" v={<>{formatCurrency(link.deposit_aed ?? 0)}<small>{link.paid_at ? 'Paid' : 'Due now'}</small></>} />
                <Tile k="Balance" v={<>{formatCurrency(link.balance_aed ?? 0)}<small>{link.balance_paid_at ? 'Paid' : 'After the inspection'}</small></>} />
              </>
            )}
          </dl>
          {link.supercar && (link.state === 'hold_active' || link.state === 'available_unreserved') && <p className="pay-visit">Allow about 2 hours with the inspector at the car.</p>}
          {!actFirst && panel}
        </div>
      </div>
    </section>
  )
}

function Tile({ k, v, wide }: { k: string; v: ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'pay-tile pay-tile--wide' : 'pay-tile'}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  )
}
