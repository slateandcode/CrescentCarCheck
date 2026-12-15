'use client'

import { useRef, useState } from 'react'
import { Car, ChevronRight, CircleHelp, ClipboardList, FileText, Layers, Settings, ShieldCheck, Star, X } from 'lucide-react'

/** The static site's menu, in its order (public/index.html). Plain links: those pages aren't Next.js. */
const LINKS = [
  { href: '/what-we-check/', label: 'What We Check', Icon: ClipboardList },
  { href: '/sample-report/', label: 'Report Preview', Icon: FileText },
  { href: '/reviews/', label: 'Reviews', Icon: Star },
  { href: '/pricing/', label: 'Packages & Prices', Icon: Layers },
  { href: '/recently-inspected/', label: 'Recently Inspected Cars', Icon: Car },
  { href: '/how-it-works/', label: 'How It Works', Icon: Settings },
  { href: '/faq/', label: 'FAQs', Icon: CircleHelp },
  { href: '/about/', label: 'About Us', Icon: ShieldCheck },
]

/** The static site's header and drawer, for the pages Next.js renders (styles: app/site.css). */
export function Navbar() {
  const menu = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  return (
    <>
      <header className="site-top">
        <div className="site-wrap site-top__in">
          <a className="site-top__logo" href="/" aria-label="Crescent Car Check, home">
            {/* eslint-disable-next-line @next/next/no-img-element -- the static site's own small logo file */}
            <img src="/assets/img/logo.webp" width={380} height={97} alt="Crescent Car Check" />
          </a>
          <nav className="site-top__nav" aria-label="Main">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href}>
                {l.label}
              </a>
            ))}
          </nav>
          <button
            className="site-top__burger"
            type="button"
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="site-menu"
            onClick={() => {
              menu.current?.showModal()
              setOpen(true)
            }}
          >
            <span />
          </button>
        </div>
      </header>

      <dialog
        ref={menu}
        id="site-menu"
        className="site-menu"
        aria-label="Menu"
        tabIndex={-1}
        onClose={() => setOpen(false)}
        // A click on the dimmed page behind the drawer lands on the dialog itself.
        onClick={(e) => e.target === menu.current && e.clientX < menu.current.getBoundingClientRect().left && menu.current.close()}
      >
        <button className="site-menu__x" type="button" aria-label="Close menu" onClick={() => menu.current?.close()}>
          <X size={24} aria-hidden />
        </button>
        <nav className="site-menu__nav" aria-label="Main">
          {LINKS.map(({ href, label, Icon }) => (
            <a key={href} href={href}>
              <Icon aria-hidden />
              {label}
              <ChevronRight aria-hidden />
            </a>
          ))}
        </nav>
      </dialog>
    </>
  )
}
