import type { Metadata } from 'next'
import { TermsReader } from '@/components/terms/TermsText'

export const metadata: Metadata = {
  title: 'Terms and Conditions',
  description: 'Terms and Conditions for Crescent Car Check vehicle inspections in the UAE.',
  alternates: { canonical: '/terms' },
}

/** The wording is in lib/terms.json; the text it replaced is in docs/terms-2026-06-01.md. */
export default function TermsPage() {
  return (
    <section className="terms-page">
      <div className="terms-page__in">
        <h1>Terms and Conditions</h1>
        <TermsReader />
      </div>
    </section>
  )
}
