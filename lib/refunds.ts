import type Stripe from 'stripe'
import { createServerClient } from '@/lib/supabase/server'
import { getStripe } from '@/lib/stripe'

/**
 * A refund made in Stripe, recorded on its booking (server-only; the webhook's
 * charge.refunded). Until this, only cancelling in the admin app marked a booking
 * refunded, so a refund made in Stripe itself kept counting as revenue.
 *
 *   refunded in full   payment_status → 'refunded' (the admin app then leaves it
 *                      out of revenue). The job itself is NOT cancelled: a refund
 *                      after the inspection doesn't undo it, and before it the
 *                      team cancels in the admin app, which frees the time.
 *   refunded in part   amount_paid → what is left, in fils — the admin app counts that.
 *
 * Skipped on purpose:
 *   - a released authorisation (the time was taken): Stripe reports it as a
 *     refunded charge too, but nothing was ever captured;
 *   - a payment the booking doesn't run on (a duplicate balance, a payment on a
 *     hold already released) — the webhook refunded those itself;
 *   - a booking that isn't 'paid' (already refunded, or cancelled in the app).
 */
export type RefundOutcome =
  | { outcome: 'refunded' | 'part_refunded' | 'ignored' }
  /** Part of a deposit + balance booking: no single field says what is left. */
  | { outcome: 'needs_review'; bookingId: string; refundedAed: number }

interface RefundRow {
  id: string
  payment_status: string
  payment_method: string | null
  stripe_payment_intent_id: string | null
  balance_paid_at: string | null
  balance_method: string | null
}

const COLS = 'id, payment_status, payment_method, stripe_payment_intent_id, balance_paid_at, balance_method'
const IGNORED: RefundOutcome = { outcome: 'ignored' }
const REF_RE = /^CCB-[A-Z0-9]{6}$/
const idOf = (x: string | { id: string } | null | undefined) => (typeof x === 'string' ? x : (x?.id ?? null))
/** What we still hold of a charge, in fils. */
const kept = (c: Stripe.Charge) => c.amount_captured - c.amount_refunded

export async function recordStripeRefund(eventCharge: Stripe.Charge): Promise<RefundOutcome> {
  // Read it fresh: deliveries can arrive late or out of order.
  const charge = await getStripe().charges.retrieve(eventCharge.id)
  const intentId = idOf(charge.payment_intent)
  if (!intentId || charge.amount_captured <= 0 || charge.amount_refunded <= 0) return IGNORED

  const intent = await getStripe().paymentIntents.retrieve(intentId)
  const db = createServerClient()
  const ref = intent.metadata?.booking_id
  const query = db.from('bookings').select(COLS)
  const { data, error } = await (ref && REF_RE.test(ref) ? query.eq('id', ref) : query.eq('stripe_payment_intent_id', intentId)).maybeSingle()
  if (error) throw error
  const b = data as RefundRow | null
  if (!b || b.payment_status !== 'paid') return IGNORED

  // Paying the balance online replaces the deposit's payment id on the booking,
  // so the deposit is then recognised by what it was for.
  const twoPart = b.payment_method === 'deposit' && b.balance_paid_at !== null
  if (b.stripe_payment_intent_id !== intentId && !(twoPart && intent.metadata?.kind === 'deposit')) return IGNORED

  if (!twoPart) {
    const left = kept(charge)
    await update(b.id, left <= 0 ? { payment_status: 'refunded' } : { amount_paid: left })
    return { outcome: left <= 0 ? 'refunded' : 'part_refunded' }
  }

  // Deposit + balance. Both online and both given back = refunded; anything less
  // (or a balance taken in cash) can't be told apart from here.
  if (b.balance_method === 'online' && (await keptOnLink(b.id)) <= 0) {
    await update(b.id, { payment_status: 'refunded' })
    return { outcome: 'refunded' }
  }
  return { outcome: 'needs_review', bookingId: b.id, refundedAed: charge.amount_refunded / 100 }
}

/** Throws on failure so the webhook answers 500 and Stripe delivers it again. */
async function update(id: string, patch: { payment_status: 'refunded' } | { amount_paid: number }): Promise<void> {
  const { error } = await createServerClient().from('bookings').update(patch).eq('id', id).eq('payment_status', 'paid')
  if (error) throw error
}

/** Fils still held across every captured payment made on the booking's link. */
async function keptOnLink(bookingId: string): Promise<number> {
  const found = await getStripe().paymentIntents.search({
    query: `metadata['booking_id']:'${bookingId}' AND metadata['flow']:'pay_link'`,
    limit: 100,
  })
  let total = 0
  for (const pi of found.data) {
    const chargeId = idOf(pi.latest_charge)
    // The search index can lag a refund by a minute: only its ids are trusted.
    if (chargeId) total += Math.max(0, kept(await getStripe().charges.retrieve(chargeId)))
  }
  return total
}
