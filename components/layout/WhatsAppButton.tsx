'use client'

import { usePathname } from 'next/navigation'
import { Phone } from 'lucide-react'
import { telHref } from '@/lib/utils'
import { trackEvent, GA_EVENTS } from '@/lib/analytics'
import { WhatsAppGlyph } from './SocialIcons'

const WHATSAPP = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '971588425010'
const PHONE = process.env.NEXT_PUBLIC_BUSINESS_PHONE || '+971 58 842 5010'

/**
 * The static site's WhatsApp / Call dock, always on screen (styles: app/site.css).
 * On a payment link the chat opens with the booking's reference, so the team
 * knows which booking it's about.
 */
export function FloatingContactButtons() {
  const ref = usePathname()?.match(/^\/pay\/(CCB-[A-Z0-9]{6})/)?.[1]
  const text = ref ? `Hi Crescent Car Check, I have a question about my booking ${ref}.` : "Hi Crescent Car Check, I'd like to book a pre-purchase car inspection."

  return (
    <div className="site-dock" role="region" aria-label="Contact Crescent Car Check">
      <a className="site-dock__wa" href={`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => trackEvent(GA_EVENTS.WHATSAPP_CLICK)}>
        <WhatsAppGlyph />
        WhatsApp us
      </a>
      <a className="site-dock__call" href={telHref(PHONE)} onClick={() => trackEvent(GA_EVENTS.PHONE_CLICK, { source: 'dock' })}>
        <Phone aria-hidden />
        Call us
      </a>
    </div>
  )
}
