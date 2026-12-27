'use client'

import { useEffect, useState, type ComponentType } from 'react'
import { formatCurrency } from '@/lib/utils'
import { useRouter } from 'next/navigation'
import { Check, Loader2, Lock } from 'lucide-react'
import { WhatsAppGlyph } from '@/components/layout/SocialIcons'
import { mapsLinkIn } from '@/lib/maps-link'
import type { PayLink } from '@/lib/pay-link'

const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '971588425010'

const CARDS = [
  ['ApplePay', 'Apple Pay'],
  ['GooglePay', 'Google Pay'],
  ['Visa', 'Visa'],
  ['Mastercard', 'Mastercard'],
]

interface Alt {
  inspection_date: string
  slot_time: string
  label: string
}

/**
 * Everything the customer does on their booking link, one state at a time:
 * pay (or pay the deposit) · pick another time · share the Google Maps link and
 * the seller's number (only what staff didn't already have) · pay the balance · done.
 */
export function PayPanel({ link, alternatives, justPaid }: { link: PayLink; alternatives: Alt[]; justPaid: boolean }) {
  const router = useRouter()

  // Back from Stripe: the webhook confirms a few seconds later — refresh until it
  // has. After ~30 s stop waiting and show the link's real state again (with a
  // note), rather than "finishing up" forever with no way forward.
  const [gaveUp, setGaveUp] = useState(false)
  const waitingForWebhook = justPaid && !gaveUp && (link.state === 'hold_active' || link.state === 'available_unreserved' || link.state === 'balance_due')
  useEffect(() => {
    if (!waitingForWebhook) return
    let n = 0
    const t = setInterval(() => {
      n += 1
      router.refresh()
      if (n >= 10) {
        clearInterval(t)
        setGaveUp(true)
      }
    }, 3000)
    return () => clearInterval(t)
  }, [waitingForWebhook, router])

  if (waitingForWebhook) {
    return (
      <div className="pay-block" role="status">
        <h2>Payment received — finishing up…</h2>
        <p>This takes a few seconds. If your time was taken while you paid, your card won’t be charged and you’ll be able to pick another.</p>
      </div>
    )
  }

  switch (link.state) {
    case 'hold_active':
    case 'available_unreserved':
    case 'balance_due':
      return (
        <>
          {justPaid && gaveUp && (
            <p className="pay-note">
              We haven’t received your payment confirmation yet. If your card was charged, please don’t pay again — message us on WhatsApp with reference{' '}
              <strong>{link.id}</strong> and we’ll confirm it.
            </p>
          )}
          <PayCard link={link} />
        </>
      )
    case 'time_taken':
      return <NewTime link={link} alternatives={alternatives} onDone={() => router.refresh()} />
    case 'details_needed':
      return <DetailsForm link={link} onDone={() => router.refresh()} />
    case 'done':
      return (
        <div className="pay-block">
          <h2>What happens next</h2>
          <ul className="pay-next">
            <li>
              <Check aria-hidden /> We confirm the inspector’s arrival time with you on WhatsApp.
            </li>
            <li>
              <Check aria-hidden /> The inspector checks the car at the seller’s location.
            </li>
            <li>
              <Check aria-hidden /> Your report arrives the moment the inspection ends.
            </li>
          </ul>
          <p className="pay-fine" style={{ marginTop: 22 }}>
            Your booking is subject to our{' '}
            <a href="/terms" target="_blank" rel="noopener">
              Terms and Conditions
            </a>
            .
          </p>
        </div>
      )
    case 'offline':
      return (
        <div className="pay-block">
          {link.payment_method === 'bank_transfer' ? (
            <>
              <h2>Pay by bank transfer</h2>
              <p>
                Transfer <strong>{formatCurrency(link.total_aed)}</strong> using <strong>{link.id}</strong> as the reference. We confirm your booking as soon as the funds arrive. Need the bank details? Message us on WhatsApp.
              </p>
            </>
          ) : (
            <p>There’s nothing to pay online for this booking — our team has the details.</p>
          )}
          <WhatsAppLink id={link.id} />
        </div>
      )
    case 'cancelled':
    default:
      return (
        <div className="pay-block">
          <p>This booking is no longer active.</p>
          <WhatsAppLink id={link.id} />
        </div>
      )
  }
}

function WhatsAppLink({ id }: { id: string }) {
  return (
    <a href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(`Hi Crescent Car Check, I have a question about my booking ${id}.`)}`} target="_blank" rel="noreferrer" className="pay-wa">
      <WhatsAppGlyph /> Message us on WhatsApp
    </a>
  )
}

/** The small print above Pay. The terms open on top, so the customer never leaves the payment. */
function PayTerms({ supercar }: { supercar: boolean }) {
  const [Window, setWindow] = useState<ComponentType<{ onClose: () => void }> | null>(null)
  const open = async (e: React.MouseEvent) => {
    e.preventDefault()
    try {
      const { default: Dialog } = await import('@/components/terms/TermsDialog')
      setWindow(() => Dialog)
    } catch {
      // The text didn't load (weak signal): the page has it too.
      window.location.href = '/terms'
    }
  }
  return (
    <>
      {supercar && (
        <p className="pay-fine">
          Luxury cars, supercars and hypercars often restrict full OBD scanning to dealership-level scanners, which are not part of our service. Any system we cannot scan is noted in your report. See clause 7 of our terms.
        </p>
      )}
      <p className="pay-fine">
        By paying, you confirm that you have read and agreed to our{' '}
        <a href="/terms" onClick={open}>
          Terms and Conditions
        </a>
        .
      </p>
      {Window && <Window onClose={() => setWindow(null)} />}
    </>
  )
}

function useCountdown(until: string | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!until) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [until])
  if (!until) return null
  const left = new Date(until).getTime() - now
  return left > 0 ? Math.ceil(left / 60_000) : 0
}

function PayCard({ link }: { link: PayLink }) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const minutes = useCountdown(link.state === 'hold_active' ? link.hold_expires_at : null)
  const what = link.state === 'balance_due' ? 'the balance' : link.payment_method === 'deposit' ? 'the deposit' : 'your inspection'

  const pay = async () => {
    setPending(true)
    setError(null)
    try {
      const res = await fetch(`/api/pay/${encodeURIComponent(link.id)}/checkout`, { method: 'POST' })
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; error?: string }
      if (!res.ok || !body.url) throw new Error(body.error || 'Could not start the payment.')
      window.location.href = body.url
    } catch (e) {
      setPending(false)
      setError(e instanceof Error ? e.message : 'Could not start the payment.')
    }
  }

  return (
    <div className="pay-block">
      {link.payment_method === 'deposit' && link.state !== 'balance_due' && (
        <p className="pay-note" style={{ marginBottom: 16 }}>
          <strong>Pay {formatCurrency(link.due_now_aed)} now.</strong> The remaining {formatCurrency(link.balance_aed ?? 0)} is due after the inspection, on this same link.
        </p>
      )}
      {link.state === 'hold_active' && minutes !== null && minutes > 0 && (
        <p className="pay-note" style={{ marginBottom: 16 }}>
          <strong>
            Your time is reserved for {minutes} more minute{minutes === 1 ? '' : 's'}.
          </strong>
        </p>
      )}
      <PayTerms supercar={link.supercar} />
      <button type="button" className="pay-btn" disabled={pending} aria-busy={pending} onClick={pay}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        Pay {what} · {formatCurrency(link.due_now_aed)}
      </button>
      {error && (
        <p className="pay-err" role="alert">
          {error}
        </p>
      )}
      <div className="pay-cards">
        {CARDS.map(([file, name]) => (
          // eslint-disable-next-line @next/next/no-img-element -- small static SVG
          <img key={file} src={`/assets/img/pay/${file}.svg`} alt={name} width={48} height={31} />
        ))}
      </div>
      <p className="pay-secure">
        <Lock aria-hidden /> You’ll pay on Stripe’s secure page.
      </p>
    </div>
  )
}

function NewTime({ link, alternatives, onDone }: { link: PayLink; alternatives: Alt[]; onDone: () => void }) {
  // Which button is saving ('flex' = "I'm flexible — closest available").
  const [pending, setPending] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (!alternatives.length) {
    return (
      <div className="pay-block">
        <h2>No free times nearby right now</h2>
        <p>Message us and we’ll find you the next free time. Nothing has been charged.</p>
        <WhatsAppLink id={link.id} />
      </div>
    )
  }

  // v456: tapping a time picks it; "I'm flexible" takes the closest one and records the consent.
  const save = async (a: Alt, flexible: boolean) => {
    const date = a.inspection_date
    const slot = a.slot_time
    setPending(flexible ? 'flex' : `${date}|${slot}`)
    setError(null)
    try {
      const res = await fetch(`/api/pay/${encodeURIComponent(link.id)}/time`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ date, slot, flexible }),
      })
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !body.ok) throw new Error(body.error || 'Could not change the time.')
      onDone()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the time.')
    } finally {
      setPending(null)
    }
  }

  return (
    <div className="pay-block">
      <h2>Closest free times</h2>
      <p>Tap a time to move your booking there.</p>
      <div className="pay-times">
        {alternatives.map((a) => {
          const v = `${a.inspection_date}|${a.slot_time}`
          return (
            <button
              key={v}
              type="button"
              disabled={pending !== null}
              onClick={() => save(a, false)}
            >
              {a.label}
              <span>{pending === v ? 'Saving…' : 'Choose'}</span>
            </button>
          )
        })}
      </div>
      <button type="button" className="pay-btn" disabled={pending !== null} aria-busy={pending === 'flex'} onClick={() => save(alternatives[0], true)}>
        {pending === 'flex' && <Loader2 className="animate-spin" aria-hidden />}
        I’m flexible — take the closest time
      </button>
      {error && (
        <p className="pay-err" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

function DetailsForm({ link, onDone }: { link: PayLink; onDone: () => void }) {
  // Only what we don't have yet (both, if the booking somehow has both but was never marked complete).
  const complete = Boolean(link.location_url && link.seller_phone)
  const askLocation = !link.location_url || complete
  const askSeller = !link.seller_phone || complete
  const [mapsLink, setMapsLink] = useState(complete ? (link.location_url ?? '') : '')
  const [seller, setSeller] = useState(complete ? (link.seller_phone ?? '') : '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pending) return
    setError(null)
    if (askLocation && !mapsLinkIn(mapsLink)) return setError('That isn’t a Google Maps link. In Google Maps tap Share, then Copy link.')
    setPending(true)
    try {
      const res = await fetch(`/api/pay/${encodeURIComponent(link.id)}/details`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sellerPhone: askSeller ? seller : '', locationUrl: askLocation ? mapsLink : '' }),
      })
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
      if (!res.ok || !body.ok) throw new Error(body.error || 'Could not save the details.')
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the details.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={save} className="pay-block pay-form">
      {askLocation && (
        <label className="pay-field">
          <span>Google Maps link</span>
          <input value={mapsLink} onChange={(e) => setMapsLink(e.target.value)} inputMode="url" autoCapitalize="none" autoCorrect="off" placeholder="https://maps.app.goo.gl/…" />
          <small>Open the car’s location in Google Maps, tap Share, then Copy link. Or ask the seller to send you theirs.</small>
        </label>
      )}
      {askSeller && (
        <label className="pay-field">
          <span>Seller or showroom phone number</span>
          <input value={seller} onChange={(e) => setSeller(e.target.value)} inputMode="tel" autoComplete="off" placeholder="+971 55 123 4567" />
          <small>So our inspector can reach whoever has the car on the day.</small>
        </label>
      )}
      {error && (
        <p className="pay-err" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="pay-btn" disabled={pending || (askLocation && !mapsLink.trim()) || (askSeller && !seller.trim())} aria-busy={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden />}
        Save details
      </button>
    </form>
  )
}
