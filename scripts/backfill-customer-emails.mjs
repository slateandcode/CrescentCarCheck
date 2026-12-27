// One-off: copy the email customers typed on Stripe's page onto their paid bookings that have none.
//
//   node scripts/backfill-customer-emails.mjs --project=<supabase ref>            shows how many it would fill
//   node scripts/backfill-customer-emails.mjs --project=<supabase ref> --apply    saves them
//
// Needs NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and STRIPE_SECRET_KEY in the environment.
// Only fills empty emails, so it is safe to run again. Run it on the live site only once Ronit says go.
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'

const project = process.argv.find((a) => a.startsWith('--project='))?.slice(10)
const apply = process.argv.includes('--apply')
const { NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key, STRIPE_SECRET_KEY: stripeKey } = process.env
if (!url || !key || !stripeKey) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY and STRIPE_SECRET_KEY first.')
if (!project || new URL(url).hostname !== `${project}.supabase.co`) throw new Error('--project must name the Supabase project in NEXT_PUBLIC_SUPABASE_URL.')

const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const stripe = new Stripe(stripeKey)
const EMPTY = 'customer_email.is.null,customer_email.eq.'

const rows = []
for (let from = 0; ; from += 1000) {
  const { data, error } = await db
    .from('bookings')
    .select('id, stripe_session_id, stripe_payment_intent_id')
    .or(EMPTY)
    .or('stripe_session_id.not.is.null,stripe_payment_intent_id.not.is.null')
    .order('id')
    .range(from, from + 999)
  if (error) throw error
  rows.push(...data)
  if (data.length < 1000) break
}

let found = 0
let failed = 0
for (const b of rows) {
  try {
    // Payment links keep only the payment, not the checkout session, so look the session up by it.
    const session = b.stripe_session_id
      ? await stripe.checkout.sessions.retrieve(b.stripe_session_id)
      : (await stripe.checkout.sessions.list({ payment_intent: b.stripe_payment_intent_id, limit: 1 })).data[0]
    const email = session?.customer_details?.email?.trim()
    if (!email) continue
    if (apply) {
      const { error } = await db.from('bookings').update({ customer_email: email }).eq('id', b.id).or(EMPTY)
      if (error) throw error
    }
    found++
  } catch (err) {
    failed++
    console.error(b.id, err.message)
  }
}
console.log(`${project}: ${rows.length} paid online without an email · ${found} ${apply ? 'saved' : 'would be filled'} · ${failed} failed`)
